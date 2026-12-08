#import <Foundation/Foundation.h>
#import <EventKit/EventKit.h>

static void writeOutput(NSData *json, NSString *outPath) {
    NSData *payload = json ?: [@"{\"authorized\":false,\"events\":[]}\n" dataUsingEncoding:NSUTF8StringEncoding];
    if (outPath.length > 0) {
        [payload writeToFile:outPath atomically:YES];
    } else {
        fwrite(payload.bytes, 1, payload.length, stdout);
        printf("\n");
    }
}

int main(int argc, const char * argv[]) {
    @autoreleasepool {
        int lookaheadHours = 168;
        NSString *calendarFilter = nil;
        NSString *outPath = nil;

        for (int i = 1; i < argc; i++) {
            NSString *arg = [NSString stringWithUTF8String:argv[i]];
            if ([arg isEqualToString:@"--hours"] && i + 1 < argc) {
                lookaheadHours = atoi(argv[++i]);
                if (lookaheadHours < 1) lookaheadHours = 24;
                if (lookaheadHours > 720) lookaheadHours = 720;
            } else if ([arg isEqualToString:@"--calendar"] && i + 1 < argc) {
                calendarFilter = [NSString stringWithUTF8String:argv[++i]];
            } else if ([arg isEqualToString:@"--out"] && i + 1 < argc) {
                outPath = [NSString stringWithUTF8String:argv[++i]];
            }
        }

        EKEventStore *store = [[EKEventStore alloc] init];
        EKAuthorizationStatus status = [EKEventStore authorizationStatusForEntityType:EKEntityTypeEvent];

        BOOL granted = NO;
        if (@available(macOS 14.0, *)) {
            if (status == EKAuthorizationStatusFullAccess) {
                granted = YES;
            } else if (status == EKAuthorizationStatusNotDetermined) {
                __block BOOL done = NO;
                __block BOOL reqGranted = NO;
                [store requestFullAccessToEventsWithCompletion:^(BOOL g, NSError * _Nullable err) {
                    (void)err;
                    reqGranted = g;
                    done = YES;
                }];
                NSDate *deadline = [NSDate dateWithTimeIntervalSinceNow:30.0];
                while (!done && [deadline timeIntervalSinceNow] > 0) {
                    [[NSRunLoop currentRunLoop] runMode:NSDefaultRunLoopMode beforeDate:[NSDate dateWithTimeIntervalSinceNow:0.05]];
                }
                granted = reqGranted;
            }
        } else {
            #pragma clang diagnostic push
            #pragma clang diagnostic ignored "-Wdeprecated-declarations"
            if (status == EKAuthorizationStatusAuthorized) {
                granted = YES;
            }
            #pragma clang diagnostic pop
        }

        if (!granted) {
            NSDictionary *denied = @{ @"authorized": @NO, @"status": @((int)status), @"events": @[] };
            writeOutput([NSJSONSerialization dataWithJSONObject:denied options:0 error:nil], outPath);
            return 0;
        }

        NSArray<EKCalendar *> *allCalendars = [store calendarsForEntityType:EKEntityTypeEvent];
        NSMutableArray<NSString *> *calendarNames = [NSMutableArray array];
        NSMutableArray<EKCalendar *> *selected = [NSMutableArray array];
        for (EKCalendar *cal in allCalendars) {
            NSString *srcTitle = cal.source.title ?: @"";
            NSString *calTitle = cal.title ?: @"";
            [calendarNames addObject:[NSString stringWithFormat:@"%@ (%@)", calTitle, srcTitle]];
            if (calendarFilter.length > 0) {
                if ([[calTitle lowercaseString] isEqualToString:[calendarFilter lowercaseString]]) {
                    [selected addObject:cal];
                }
            } else {
                [selected addObject:cal];
            }
        }

        if (selected.count == 0) {
            NSDictionary *empty = @{ @"authorized": @YES, @"calendarCount": @(allCalendars.count), @"calendars": calendarNames, @"events": @[] };
            writeOutput([NSJSONSerialization dataWithJSONObject:empty options:0 error:nil], outPath);
            return 0;
        }

        NSDate *now = [NSDate date];
        NSDate *endWindow = [now dateByAddingTimeInterval:(NSTimeInterval)lookaheadHours * 3600.0];
        NSPredicate *pred = [store predicateForEventsWithStartDate:now endDate:endWindow calendars:selected];
        NSArray<EKEvent *> *rawEvents = [store eventsMatchingPredicate:pred];

        NSMutableArray *jsonEvents = [NSMutableArray array];
        for (EKEvent *ev in rawEvents) {
            if (ev.allDay) continue;
            if (ev.status == EKEventStatusCanceled) continue;
            if ([ev.endDate compare:now] != NSOrderedDescending) continue;

            NSMutableDictionary *item = [NSMutableDictionary dictionary];
            item[@"subject"] = ev.title ?: @"Meeting";
            item[@"startMs"] = @((long long)([ev.startDate timeIntervalSince1970] * 1000.0));
            item[@"endMs"] = @((long long)([ev.endDate timeIntervalSince1970] * 1000.0));
            item[@"location"] = ev.location ?: @"";
            item[@"notes"] = ev.notes ?: @"";
            item[@"url"] = ev.URL.absoluteString ?: @"";
            item[@"calendar"] = ev.calendar.title ?: @"";
            [jsonEvents addObject:item];
        }

        NSDictionary *payload = @{
            @"authorized": @YES,
            @"calendarCount": @(allCalendars.count),
            @"calendars": calendarNames,
            @"events": jsonEvents
        };
        writeOutput([NSJSONSerialization dataWithJSONObject:payload options:0 error:nil], outPath);
    }
    return 0;
}

#import <Foundation/Foundation.h>
#import <EventKit/EventKit.h>

int main(int argc, const char * argv[]) {
    @autoreleasepool {
        int lookaheadHours = 168;
        NSString *calendarFilter = nil;

        for (int i = 1; i < argc; i++) {
            NSString *arg = [NSString stringWithUTF8String:argv[i]];
            if ([arg isEqualToString:@"--hours"] && i + 1 < argc) {
                lookaheadHours = atoi(argv[++i]);
                if (lookaheadHours < 1) lookaheadHours = 24;
                if (lookaheadHours > 720) lookaheadHours = 720;
            } else if ([arg isEqualToString:@"--calendar"] && i + 1 < argc) {
                calendarFilter = [NSString stringWithUTF8String:argv[++i]];
            }
        }

        EKEventStore *store = [[EKEventStore alloc] init];
        EKAuthorizationStatus status = [EKEventStore authorizationStatusForEntityType:EKEntityTypeEvent];

        BOOL granted = NO;
        if (@available(macOS 14.0, *)) {
            if (status == EKAuthorizationStatusFullAccess) {
                granted = YES;
            } else if (status == EKAuthorizationStatusNotDetermined) {
                dispatch_semaphore_t sem = dispatch_semaphore_create(0);
                __block BOOL reqGranted = NO;
                [store requestFullAccessToEventsWithCompletion:^(BOOL g, NSError * _Nullable err) {
                    (void)err;
                    reqGranted = g;
                    dispatch_semaphore_signal(sem);
                }];
                dispatch_semaphore_wait(sem, dispatch_time(DISPATCH_TIME_NOW, (int64_t)(4 * NSEC_PER_SEC)));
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
            printf("{\"authorized\":false,\"events\":[]}\n");
            return 0;
        }

        NSArray<EKCalendar *> *allCalendars = [store calendarsForEntityType:EKEntityTypeEvent];
        NSMutableArray<EKCalendar *> *selected = [NSMutableArray array];
        for (EKCalendar *cal in allCalendars) {
            if (calendarFilter.length > 0) {
                if ([[cal.title lowercaseString] isEqualToString:[calendarFilter lowercaseString]]) {
                    [selected addObject:cal];
                }
            } else {
                [selected addObject:cal];
            }
        }

        if (selected.count == 0) {
            printf("{\"authorized\":true,\"events\":[]}\n");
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
            @"events": jsonEvents
        };
        NSData *json = [NSJSONSerialization dataWithJSONObject:payload options:0 error:nil];
        if (json) {
            fwrite(json.bytes, 1, json.length, stdout);
            printf("\n");
        } else {
            printf("{\"authorized\":true,\"events\":[]}\n");
        }
    }
    return 0;
}

#import <Foundation/Foundation.h>
#import <IOKit/IOKitLib.h>

typedef struct __IOHIDEventSystemClient *IOHIDEventSystemClientRef;
typedef struct __IOHIDServiceClient *IOHIDServiceClientRef;
typedef struct __IOHIDEvent *IOHIDEventRef;

extern IOHIDEventSystemClientRef IOHIDEventSystemClientCreate(CFAllocatorRef allocator);
extern int IOHIDEventSystemClientSetMatching(IOHIDEventSystemClientRef client, CFDictionaryRef match);
extern CFArrayRef IOHIDEventSystemClientCopyServices(IOHIDEventSystemClientRef client);
extern CFTypeRef IOHIDServiceClientCopyProperty(IOHIDServiceClientRef service, CFStringRef property);
extern IOHIDEventRef IOHIDServiceClientCopyEvent(IOHIDServiceClientRef service, int64_t type, int32_t options, int64_t timestamp);
extern double IOHIDEventGetFloatValue(IOHIDEventRef event, int32_t field);

#define kIOHIDEventTypeTemperature 15
#define kIOHIDEventFieldTemperatureLevel (kIOHIDEventTypeTemperature << 16)

static BOOL matchesAny(NSString *name, NSArray<NSString *> *prefixes) {
    NSString *lower = [name lowercaseString];
    for (NSString *p in prefixes) {
        if ([lower containsString:p]) {
            return YES;
        }
    }
    return NO;
}

static NSDictionary *readGpuPerformanceStats(void) {
    CFMutableDictionaryRef matching = IOServiceMatching("IOAccelerator");
    if (!matching) return nil;

    io_iterator_t iter = IO_OBJECT_NULL;
    if (IOServiceGetMatchingServices(kIOMainPortDefault, matching, &iter) != KERN_SUCCESS) {
        return nil;
    }

    NSDictionary *result = nil;
    io_registry_entry_t entry;
    while ((entry = IOIteratorNext(iter)) != IO_OBJECT_NULL) {
        CFTypeRef perfRef = IORegistryEntryCreateCFProperty(entry, CFSTR("PerformanceStatistics"), kCFAllocatorDefault, 0);
        if (perfRef && CFGetTypeID(perfRef) == CFDictionaryGetTypeID()) {
            NSDictionary *perf = (__bridge_transfer NSDictionary *)perfRef;
            NSNumber *dev = perf[@"Device Utilization %"];
            NSNumber *ren = perf[@"Renderer Utilization %"];
            NSNumber *til = perf[@"Tiler Utilization %"];
            NSNumber *mem = perf[@"In use system memory"];
            if (dev || ren || til) {
                NSMutableDictionary *gpu = [NSMutableDictionary dictionary];
                if (dev) gpu[@"devicePct"] = dev;
                if (ren) gpu[@"rendererPct"] = ren;
                if (til) gpu[@"tilerPct"] = til;
                if (mem) gpu[@"memBytes"] = mem;
                result = gpu;
                IOObjectRelease(entry);
                break;
            }
        } else if (perfRef) {
            CFRelease(perfRef);
        }
        IOObjectRelease(entry);
    }
    IOObjectRelease(iter);
    return result;
}

int main(void) {
    @autoreleasepool {
        NSMutableDictionary *out = [NSMutableDictionary dictionary];

        // 1. Read GPU PerformanceStatistics directly via IOKit (zero text-dump overhead)
        NSDictionary *gpu = readGpuPerformanceStats();
        if (gpu) {
            out[@"gpu"] = gpu;
        }

        // 2. Read Apple Silicon thermal sensors via IOHIDEventSystemClient
        IOHIDEventSystemClientRef client = IOHIDEventSystemClientCreate(kCFAllocatorDefault);
        double allSum = 0.0;
        int allCount = 0;
        double maxTemp = -1.0;

        double cpuSum = 0.0;
        int cpuCount = 0;
        double gpuSum = 0.0;
        int gpuCount = 0;
        double batterySum = 0.0;
        int batteryCount = 0;

        if (client) {
            NSDictionary *match = @{
                @"PrimaryUsagePage": @(0xff00),
                @"PrimaryUsage": @(5)
            };
            IOHIDEventSystemClientSetMatching(client, (__bridge CFDictionaryRef)match);

            CFArrayRef services = IOHIDEventSystemClientCopyServices(client);
            if (services) {
                CFIndex count = CFArrayGetCount(services);
                for (CFIndex i = 0; i < count; i++) {
                    IOHIDServiceClientRef svc = (IOHIDServiceClientRef)CFArrayGetValueAtIndex(services, i);
                    CFTypeRef prop = IOHIDServiceClientCopyProperty(svc, CFSTR("Product"));
                    NSString *name = nil;
                    if (prop && CFGetTypeID(prop) == CFStringGetTypeID()) {
                        name = (__bridge_transfer NSString *)prop;
                    } else if (prop) {
                        CFRelease(prop);
                    }

                    IOHIDEventRef ev = IOHIDServiceClientCopyEvent(svc, kIOHIDEventTypeTemperature, 0, 0);
                    if (ev) {
                        double temp = IOHIDEventGetFloatValue(ev, kIOHIDEventFieldTemperatureLevel);
                        CFRelease(ev);

                        if (temp > 5.0 && temp < 130.0) {
                            NSString *safeName = name ?: @"Sensor";
                            allSum += temp;
                            allCount++;
                            if (temp > maxTemp) maxTemp = temp;

                            if (matchesAny(safeName, @[@"tdie", @"soc mtr", @"ecpu", @"pcpu", @"cpu"])) {
                                cpuSum += temp;
                                cpuCount++;
                            }
                            if (matchesAny(safeName, @[@"gpu", @"tg0", @"agx"])) {
                                gpuSum += temp;
                                gpuCount++;
                            }
                            if (matchesAny(safeName, @[@"gas gauge", @"battery", @"tb0"])) {
                                batterySum += temp;
                                batteryCount++;
                            }
                        }
                    }
                }
                CFRelease(services);
            }
            CFRelease(client);
        }

        if (allCount > 0) {
            out[@"avgC"] = @(round((allSum / allCount) * 10.0) / 10.0);
            out[@"maxC"] = @(round(maxTemp * 10.0) / 10.0);
        }
        if (cpuCount > 0) {
            out[@"cpuC"] = @(round((cpuSum / cpuCount) * 10.0) / 10.0);
        } else if (allCount > 0) {
            out[@"cpuC"] = out[@"avgC"];
        }
        if (gpuCount > 0) {
            out[@"gpuC"] = @(round((gpuSum / gpuCount) * 10.0) / 10.0);
        }
        if (batteryCount > 0) {
            out[@"batteryC"] = @(round((batterySum / batteryCount) * 10.0) / 10.0);
        }
        out[@"sensorCount"] = @(allCount);

        NSData *json = [NSJSONSerialization dataWithJSONObject:out options:0 error:nil];
        if (json) {
            fwrite(json.bytes, 1, json.length, stdout);
            printf("\n");
        } else {
            printf("{\"sensorCount\":0}\n");
        }
    }
    return 0;
}

/** The greeting's key for an hour of the day (0-23), in lib/i18n-*. */
export function greetingKey(hour: number): string {
    if (hour < 12) return "dashboard.greeting.morning";
    if (hour < 18) return "dashboard.greeting.afternoon";
    return "dashboard.greeting.evening";
}

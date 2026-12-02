const dateFormatter = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const timeFormatter = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC', timeZoneName: 'short' });
export const dateLabel = (value: string | null): string => value ? dateFormatter.format(new Date(`${value}T00:00:00Z`)) : 'Not set';
export const timeLabel = (value: string): string => timeFormatter.format(new Date(value));
export const initials = (company: string): string => company.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();

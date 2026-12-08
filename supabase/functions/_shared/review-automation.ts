export interface ReviewAutomationSchedule {
  type: 'always' | 'scheduled';
  from?: string;
  to?: string;
}

export function isReviewAutomationActive(
  schedule: ReviewAutomationSchedule | null | undefined,
  timeZone: string | null | undefined,
  now = new Date(),
): boolean {
  if (!schedule || schedule.type === 'always') return true;
  if (schedule.type !== 'scheduled' || !schedule.from || !schedule.to) return false;
  try {
    const localTime = new Intl.DateTimeFormat('en-GB', {
      timeZone: timeZone || 'UTC',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(now);
    const toMinutes = (value: string) => {
      const match = /^(\d{2}):(\d{2})$/.exec(value);
      if (!match) return null;
      const h = Number(match[1]);
      const m = Number(match[2]);
      return h <= 23 && m <= 59 ? h * 60 + m : null;
    };
    const current = toMinutes(localTime);
    const from = toMinutes(schedule.from);
    const to = toMinutes(schedule.to);
    if (current === null || from === null || to === null) return false;
    if (from <= to) return current >= from && current <= to;
    return current >= from || current <= to;
  } catch {
    return false;
  }
}

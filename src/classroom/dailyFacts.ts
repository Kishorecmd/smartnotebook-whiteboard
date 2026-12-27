export const topics = ['day', 'time', 'week', 'month', 'year'] as const;
export type Topic = typeof topics[number];
const day = 86400000;

export function dailyFacts(now: number, timeZone: string): Record<Topic, string[]> {
  const format = (options: Intl.DateTimeFormatOptions, t = now) =>
    new Intl.DateTimeFormat('en-IN', {timeZone, ...options}).format(t);
  const weekday = format({weekday:'long'});
  const year = format({year:'numeric'});
  const month = format({month:'long'});
  const monthNumber = Number(format({month:'numeric'}));
  const count = new Date(Date.UTC(Number(year), monthNumber, 0)).getUTCDate();
  const monday = now - ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].indexOf(weekday) * day;
  const short = (t: number) => format({day:'numeric', month:'short'}, t);
  return {
    day: [weekday, 'What day comes after ' + weekday + '?', 'Tomorrow is ' + format({weekday:'long'}, now + day) + '.'],
    time: [format({hour:'numeric',minute:'2-digit',hour12:true}), 'How many minutes make an hour?', '60 minutes make one hour.'],
    week: [short(monday) + ' – ' + short(monday + 6 * day), 'How many days make a week?', 'Seven days, from Monday to Sunday.'],
    month: [month, 'How many days are in ' + month + ' this year?', month + ' has ' + count + ' days.'],
    year: [year, 'How long does Earth take to travel around the Sun once?', 'One year, or about 365 days.']
  };
}

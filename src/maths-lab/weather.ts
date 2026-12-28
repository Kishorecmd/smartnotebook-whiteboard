import { useEffect, useState } from 'react';
import { classroomRequest } from '../dashboard/data';
import { dateKey, WeatherSchema } from '../dashboard/model';

/** Today's outside temperature from the class weather, or null when there is no reading for today. */
export function useClassroomWeather(): number | null {
  const [temperature, setTemperature] = useState<number | null>(null);
  useEffect(() => {
    const stop = new AbortController();
    classroomRequest('weather', undefined, stop.signal).then((reply) => {
      const weather = WeatherSchema.parse(reply);
      if (!stop.signal.aborted && dateKey(weather.updatedAt, 'Asia/Kolkata') === dateKey(Date.now(), 'Asia/Kolkata')) setTemperature(weather.temperature);
    }).catch(() => { /* Without a reading the thermometer simply has no outside button. */ });
    return () => stop.abort();
  }, []);
  return temperature;
}

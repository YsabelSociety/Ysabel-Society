import { useEffect, useState } from 'react';

// Prishtina and Tirana share a calendar day, including daylight-saving changes.
const calendarClock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Tirane', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function calendarToday(now = new Date()) {
  return calendarClock.format(now);
}

export function useCalendarToday() {
  const [today, setToday] = useState(calendarToday);
  useEffect(() => {
    const update = () => setToday(calendarToday());
    const timer = window.setInterval(update, 15000);
    document.addEventListener('visibilitychange', update);
    window.addEventListener('focus', update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('focus', update);
    };
  }, []);
  return today;
}

/* Time & Productivity Tools — shared logic.
   Pure functions, no DOM access, so they can be tested with node.
   UMD export: works in the browser (window.TimeTools) and in node (require). */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.TimeTools = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  /* --- Countdown math --- */
  // Split a total number of seconds into days / hours / minutes / seconds.
  function breakdownSeconds(totalSeconds) {
    var total = Math.max(0, Math.floor(totalSeconds));
    var days = Math.floor(total / 86400);
    var hours = Math.floor((total % 86400) / 3600);
    var minutes = Math.floor((total % 3600) / 60);
    var seconds = total % 60;
    return { days: days, hours: hours, minutes: minutes, seconds: seconds };
  }

  // Whole seconds remaining between two Date objects (never negative).
  function secondsUntil(target, now) {
    return Math.max(0, Math.floor((target.getTime() - now.getTime()) / 1000));
  }

  /* --- Unix timestamps --- */
  // Unix seconds -> "2024-01-01 00:00:00 UTC"
  function timestampToUTC(ts, isMilliseconds) {
    var ms = isMilliseconds ? Number(ts) : Number(ts) * 1000;
    var d = new Date(ms);
    if (isNaN(d.getTime())) return null;
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()) +
      ' ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + ':' + pad(d.getUTCSeconds()) + ' UTC';
  }

  // "2024-01-01" + "00:00:00" (UTC) -> Unix seconds. Returns null on bad input.
  function dateToUnixUTC(dateStr, timeStr) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr || '');
    if (!m) return null;
    var t = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(timeStr || '00:00');
    if (!t) return null;
    var ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +(t[1] || 0), +(t[2] || 0), +(t[3] || 0));
    return Math.floor(ms / 1000);
  }

  /* --- Time zones (DST handled by Intl) --- */
  // Offset of a time zone from UTC, in minutes, at a given instant.
  function getTimeZoneOffsetMinutes(date, timeZone) {
    var dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
    });
    var parts = {};
    dtf.formatToParts(date).forEach(function (p) { parts[p.type] = p.value; });
    var asUTC = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
    return Math.round((asUTC - date.getTime()) / 60000);
  }

  // A wall-clock date+time in a given zone -> the instant (Date) it represents.
  function zonedTimeToUtc(dateStr, timeStr, timeZone) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr || '');
    var t = /^(\d{2}):(\d{2})$/.exec(timeStr || '');
    if (!m || !t) return null;
    var guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +t[1], +t[2]);
    var offset = getTimeZoneOffsetMinutes(new Date(guess), timeZone);
    var utc = new Date(guess - offset * 60000);
    // Second pass corrects for DST transitions near the guess.
    var offset2 = getTimeZoneOffsetMinutes(utc, timeZone);
    if (offset2 !== offset) utc = new Date(guess - offset2 * 60000);
    return utc;
  }

  // Format a Date in a given zone as "YYYY-MM-DD HH:mm".
  function formatInZone(date, timeZone) {
    var dtf = new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    });
    return dtf.format(date).replace(', ', ' ');
  }

  // Short zone abbreviation, e.g. "EST", "BST", "PDT".
  function zoneAbbreviation(date, timeZone) {
    try {
      var parts = new Intl.DateTimeFormat('en-US', {
        timeZone: timeZone, timeZoneName: 'short'
      }).formatToParts(date);
      var tz = parts.find(function (p) { return p.type === 'timeZoneName'; });
      return tz ? tz.value : '';
    } catch (e) { return ''; }
  }

  // Convert a wall-clock date/time from one zone to another.
  // Returns { date, time, dateTime, abbreviation } in the target zone, or null.
  function convertTime(dateStr, timeStr, fromZone, toZone) {
    var utc = zonedTimeToUtc(dateStr, timeStr, fromZone);
    if (!utc) return null;
    var formatted = formatInZone(utc, toZone);
    var parts = formatted.split(' ');
    return {
      date: parts[0], time: parts[1], dateTime: formatted,
      abbreviation: zoneAbbreviation(utc, toZone)
    };
  }

  /* --- Seasonal countdowns --- */
  // Next 25 December at 00:00 local time, on or after `from`.
  function nextChristmas(from) {
    var y = from.getFullYear();
    var target = new Date(y, 11, 25, 0, 0, 0);
    if (target.getTime() <= from.getTime()) target = new Date(y + 1, 11, 25, 0, 0, 0);
    return target;
  }

  // Next 1 January at 00:00 local time, strictly after `from`.
  function nextNewYear(from) {
    return new Date(from.getFullYear() + 1, 0, 1, 0, 0, 0);
  }

  /* --- Meeting planner --- */
  // Overlapping 09:00-17:00 working hours across 2-4 zones on a date.
  // Returns { hasOverlap, startUtc, endUtc, overlapHours, perZone }.
  function workingHoursOverlap(zones, dateStr) {
    var perZone = zones.map(function (z) {
      var start = zonedTimeToUtc(dateStr, '09:00', z);
      var end = zonedTimeToUtc(dateStr, '17:00', z);
      return { zone: z, startUtc: start, endUtc: end };
    });
    var startMs = Math.max.apply(null, perZone.map(function (p) { return p.startUtc.getTime(); }));
    var endMs = Math.min.apply(null, perZone.map(function (p) { return p.endUtc.getTime(); }));
    var hasOverlap = endMs > startMs;
    return {
      hasOverlap: hasOverlap,
      startUtc: hasOverlap ? new Date(startMs) : null,
      endUtc: hasOverlap ? new Date(endMs) : null,
      overlapHours: hasOverlap ? (endMs - startMs) / 3600000 : 0,
      perZone: perZone
    };
  }

  /* --- Stopwatch / Pomodoro formatting --- */
  // Milliseconds -> "MM:SS.cc" (or "HH:MM:SS.cc" past an hour).
  function formatStopwatch(ms) {
    var totalCs = Math.floor(ms / 10);
    var cs = totalCs % 100;
    var totalSeconds = Math.floor(totalCs / 100);
    var s = totalSeconds % 60;
    var totalMinutes = Math.floor(totalSeconds / 60);
    var m = totalMinutes % 60;
    var h = Math.floor(totalMinutes / 60);
    var base = pad(m) + ':' + pad(s) + '.' + pad(cs);
    return h > 0 ? pad(h) + ':' + base : base;
  }

  // Seconds -> "25:00".
  function formatMinutesSeconds(totalSeconds) {
    var s = Math.max(0, Math.floor(totalSeconds));
    return pad(Math.floor(s / 60)) + ':' + pad(s % 60);
  }

  /* --- Shared zone list for the pickers --- */
  var TIME_ZONES = [
    ['America/New_York', 'New York (Eastern)'],
    ['America/Chicago', 'Chicago (Central)'],
    ['America/Denver', 'Denver (Mountain)'],
    ['America/Los_Angeles', 'Los Angeles (Pacific)'],
    ['America/Anchorage', 'Anchorage (Alaska)'],
    ['Pacific/Honolulu', 'Honolulu (Hawaii)'],
    ['America/Toronto', 'Toronto'],
    ['America/Mexico_City', 'Mexico City'],
    ['America/Sao_Paulo', 'São Paulo'],
    ['Europe/London', 'London'],
    ['Europe/Paris', 'Paris'],
    ['Europe/Berlin', 'Berlin'],
    ['Europe/Madrid', 'Madrid'],
    ['Europe/Moscow', 'Moscow'],
    ['Africa/Cairo', 'Cairo'],
    ['Africa/Lagos', 'Lagos'],
    ['Asia/Dubai', 'Dubai'],
    ['Asia/Karachi', 'Karachi'],
    ['Asia/Kolkata', 'Mumbai / Kolkata'],
    ['Asia/Dhaka', 'Dhaka'],
    ['Asia/Bangkok', 'Bangkok'],
    ['Asia/Singapore', 'Singapore'],
    ['Asia/Shanghai', 'Shanghai'],
    ['Asia/Tokyo', 'Tokyo'],
    ['Asia/Seoul', 'Seoul'],
    ['Australia/Sydney', 'Sydney'],
    ['Australia/Melbourne', 'Melbourne'],
    ['Pacific/Auckland', 'Auckland']
  ];

  return {
    pad: pad,
    breakdownSeconds: breakdownSeconds,
    secondsUntil: secondsUntil,
    timestampToUTC: timestampToUTC,
    dateToUnixUTC: dateToUnixUTC,
    getTimeZoneOffsetMinutes: getTimeZoneOffsetMinutes,
    zonedTimeToUtc: zonedTimeToUtc,
    formatInZone: formatInZone,
    zoneAbbreviation: zoneAbbreviation,
    convertTime: convertTime,
    nextChristmas: nextChristmas,
    nextNewYear: nextNewYear,
    workingHoursOverlap: workingHoursOverlap,
    formatStopwatch: formatStopwatch,
    formatMinutesSeconds: formatMinutesSeconds,
    TIME_ZONES: TIME_ZONES
  };
});

import { describe, expect, it } from 'vitest';
import { buildCalDavQueryXml, buildVEventIcs, normalizeDavUrl, parseMultiStatusXml, parseVTodoItems } from './davClient';
import { parseIcs } from './ics';

describe('CalDAV & CardDAV protocol helpers', () => {
  it('validates http/https DAV endpoints and rejects unsafe schemes', () => {
    expect(normalizeDavUrl('https://cloud.example.de/remote.php/dav/calendars/user/family/')).toBe(
      'https://cloud.example.de/remote.php/dav/calendars/user/family/',
    );
    expect(normalizeDavUrl('http://192.168.1.20:5232/family/')).toBe('http://192.168.1.20:5232/family/');
    expect(normalizeDavUrl('javascript:alert(1)')).toBeUndefined();
  });

  it('builds CalDAV REPORT XML and parses multi-status XML regardless of namespace prefixes', () => {
    const xml = buildCalDavQueryXml(new Date('2026-05-01T00:00:00Z'), new Date('2026-06-01T00:00:00Z'), 'VEVENT');
    expect(xml).toContain('time-range start="20260501T000000Z" end="20260601T000000Z"');

    const response = `<?xml version="1.0" encoding="utf-8"?>
      <d:multistatus xmlns:d="DAV:" xmlns:cal="urn:ietf:params:xml:ns:caldav">
        <d:response>
          <d:href>/dav/cal/ev1.ics</d:href>
          <d:propstat>
            <d:prop>
              <d:getetag>"abc-1"</d:getetag>
              <cal:calendar-data>BEGIN:VCALENDAR
BEGIN:VEVENT
UID:ev1
SUMMARY:Familienessen &amp; Spiele
END:VEVENT
END:VCALENDAR</cal:calendar-data>
            </d:prop>
          </d:propstat>
        </d:response>
      </d:multistatus>`;

    const resources = parseMultiStatusXml(response);
    expect(resources).toHaveLength(1);
    expect(resources[0].href).toBe('/dav/cal/ev1.ics');
    expect(resources[0].etag).toBe('"abc-1"');
    expect(resources[0].data).toContain('SUMMARY:Familienessen & Spiele');
  });

  it('builds round-trippable VEVENT ICS payloads for Two-Way CalDAV PUT', () => {
    const ics = buildVEventIcs({
      uid: 'hw-1',
      title: 'Zahnarzt, Kontrolle',
      start: new Date('2026-05-12T09:00:00Z'),
      end: new Date('2026-05-12T09:45:00Z'),
      location: 'Hauptstr. 5',
      notes: 'Bonusheft mitnehmen',
    });
    const parsed = parseIcs(ics, new Date('2026-05-01T00:00:00Z'), new Date('2026-05-31T00:00:00Z'));
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      uid: 'hw-1',
      title: 'Zahnarzt, Kontrolle',
      location: 'Hauptstr. 5',
      notes: 'Bonusheft mitnehmen',
    });
  });

  it('parses CalDAV VTODO tasks with status and due dates', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'BEGIN:VTODO',
      'UID:t1',
      'SUMMARY:Batterien kaufen',
      'STATUS:NEEDS-ACTION',
      'DUE;VALUE=DATE:20260520',
      'END:VTODO',
      'BEGIN:VTODO',
      'UID:t2',
      'SUMMARY:Steuer erledigt',
      'STATUS:COMPLETED',
      'END:VTODO',
      'END:VCALENDAR',
    ].join('\r\n');

    expect(parseVTodoItems(ics)).toEqual([
      { uid: 't1', text: 'Batterien kaufen', done: false, due: '2026-05-20' },
      { uid: 't2', text: 'Steuer erledigt', done: true },
    ]);
  });
});

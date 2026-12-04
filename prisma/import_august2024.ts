import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();
const CSV_DIR = path.join(__dirname, 'csv_aug2024');

interface Row {
  fullName: string;
  couponNumber: string;
  phone1: string;
  phone2: string;
  phone3: string;
  guestsCount: string;
  pairsCount: string;
  passportCount: string;
  age: string;
  insteadOf: string;
  guestFullName: string;
  guestPhone: string;
  leftStatus: string;
  leftReason: string;
  sms: string;
  notes: string;
  presNumber: string;
  time: string;
}

function tokenizeCSVLine(line: string): string[] {
  const tokens: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') { field += '"'; i++; }
        else { inQuotes = false; }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') { inQuotes = true; }
      else if (ch === ',') { tokens.push(field); field = ''; }
      else { field += ch; }
    }
  }
  tokens.push(field);
  return tokens;
}

function parseCSVRows(filePath: string): Row[] {
  const raw = fs.readFileSync(filePath, 'utf-8').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  // Split respecting quoted fields (handle embedded newlines)
  const lines: string[] = [];
  let cur = '';
  let inQ = false;
  for (const ch of raw) {
    if (ch === '"') { inQ = !inQ; cur += ch; }
    else if (ch === '\n' && !inQ) { lines.push(cur); cur = ''; }
    else { cur += ch; }
  }
  if (cur.trim()) lines.push(cur);

  // Skip 8 header rows (6 stats + 2 column-header rows due to "№\nкупона" cell)
  const dataLines = lines.slice(8);

  return dataLines
    .map(line => {
      const f = tokenizeCSVLine(line);
      while (f.length < 18) f.push('');
      return {
        fullName:      f[0]?.trim()  ?? '',
        couponNumber:  f[1]?.trim()  ?? '',
        phone1:        f[2]?.trim()  ?? '',
        phone2:        f[3]?.trim()  ?? '',
        phone3:        f[4]?.trim()  ?? '',
        guestsCount:   f[5]?.trim()  ?? '',
        pairsCount:    f[6]?.trim()  ?? '',
        passportCount: f[7]?.trim()  ?? '',
        age:           f[8]?.trim()  ?? '',
        insteadOf:     f[9]?.trim()  ?? '',
        guestFullName: f[10]?.trim() ?? '',
        guestPhone:    f[11]?.trim() ?? '',
        leftStatus:    f[12]?.trim() ?? '',
        leftReason:    f[13]?.trim() ?? '',
        sms:           f[14]?.trim() ?? '',
        notes:         f[15]?.trim() ?? '',
        presNumber:    f[16]?.trim() ?? '',
        time:          f[17]?.trim() ?? '',
      };
    })
    .filter(r => r.fullName || r.couponNumber || r.phone1);
}

function isValidPhone(raw: string): boolean {
  if (!raw || raw.trim() === '' || raw.trim() === '-') return false;
  const dotCount = (raw.match(/\./g) || []).length;
  if (dotCount >= 2) return false; // looks like a date
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 11;
}

function cleanPhone(raw: string): string {
  return raw.replace(/\D/g, '');
}

function getPresNum(row: Row): number | null {
  if (row.presNumber && /^[123]$/.test(row.presNumber)) return parseInt(row.presNumber);
  if (row.couponNumber) {
    const m = row.couponNumber.match(/^([123])[.\-]/);
    if (m) return parseInt(m[1]);
  }
  const tmap: Record<string, number> = { '10:00': 1, '14:00': 2, '18:00': 3 };
  if (row.time && tmap[row.time]) return tmap[row.time];
  return null;
}

function toInt(s: string): number | undefined {
  const n = parseInt(s);
  return isNaN(n) ? undefined : n;
}

const TRIPS = [
  {
    name: 'T1240810',
    teamName: 'T1',
    startDate: new Date('2024-08-10T00:00:00.000Z'),
    endDate: new Date('2024-08-11T23:59:59.000Z'),
    days: ['10.08', '11.08'],
  },
  {
    name: 'T1240814',
    teamName: 'T1',
    startDate: new Date('2024-08-14T00:00:00.000Z'),
    endDate: new Date('2024-08-18T23:59:59.000Z'),
    days: ['14.08', '15.08', '17.08', '18.08'],
  },
  {
    name: 'T1240821',
    teamName: 'T1',
    startDate: new Date('2024-08-21T00:00:00.000Z'),
    endDate: new Date('2024-08-25T23:59:59.000Z'),
    days: ['21.08', '22.08', '24.08', '25.08'],
  },
  {
    name: 'T1240830',
    teamName: 'T1',
    startDate: new Date('2024-08-30T00:00:00.000Z'),
    endDate: new Date('2024-09-02T23:59:59.000Z'),
    days: ['30.08', '31.08', '01.09', '02.09'],
  },
];

const DAY_TO_DATE: Record<string, string> = {
  '10.08': '2024-08-10',
  '11.08': '2024-08-11',
  '14.08': '2024-08-14',
  '15.08': '2024-08-15',
  '17.08': '2024-08-17',
  '18.08': '2024-08-18',
  '21.08': '2024-08-21',
  '22.08': '2024-08-22',
  '24.08': '2024-08-24',
  '25.08': '2024-08-25',
  '30.08': '2024-08-30',
  '31.08': '2024-08-31',
  '01.09': '2024-09-01',
  '02.09': '2024-09-02',
};

async function main() {
  const admin = await prisma.user.findUnique({ where: { email: 'admin@slp.com' } });
  if (!admin) throw new Error('Admin user not found. Run seed first.');

  let totalImported = 0;
  let totalSkipped = 0;

  for (const tripDef of TRIPS) {
    console.log(`\n=== Trip ${tripDef.name} ===`);

    const trip = await prisma.trip.create({
      data: {
        name: tripDef.name,
        teamName: tripDef.teamName,
        startDate: tripDef.startDate,
        endDate: tripDef.endDate,
        status: 'ACTIVE',
        createdById: admin.id,
      },
    });

    for (const day of tripDef.days) {
      const dateStr = DAY_TO_DATE[day];
      const csvPath = path.join(CSV_DIR, `${day}.csv`);

      if (!fs.existsSync(csvPath)) {
        console.log(`  ${day}: CSV not found — skip`);
        continue;
      }

      const [dd, mm] = day.split('.');
      const dateObj = new Date(dateStr + 'T10:00:00.000Z');

      // 3 presentations per day
      const pres: Record<number, { id: string }> = {};
      for (const pNum of [1, 2, 3] as const) {
        const timeStr = pNum === 1 ? '10:00' : pNum === 2 ? '14:00' : '18:00';
        const presName = `T1 ${dd}.${mm} #${pNum}`;
        const p = await prisma.presentation.create({
          data: {
            tripId: trip.id,
            name: presName,
            date: new Date(`${dateStr}T00:00:00.000Z`),
            time: timeStr,
            number: pNum,
            status: 'COMPLETED',
            createdById: admin.id,
          },
        });
        pres[pNum] = p;
      }

      const rows = parseCSVRows(csvPath);

      const guestList = await prisma.guestList.create({
        data: {
          tripId: trip.id,
          date: dateStr,
          fileName: `${day}.csv`,
          createdById: admin.id,
          totalCount: rows.length,
        },
      });

      let imported = 0;
      let skipped = 0;

      for (const row of rows) {
        const presNum = getPresNum(row);
        if (!presNum || !pres[presNum]) { skipped++; continue; }

        if (!isValidPhone(row.phone1)) { skipped++; continue; }

        const phone = cleanPhone(row.phone1);
        const phone2 = row.phone2 && isValidPhone(row.phone2) ? cleanPhone(row.phone2) : undefined;
        const phone3 = row.phone3 && isValidPhone(row.phone3) ? cleanPhone(row.phone3) : undefined;
        const guestPhone = row.guestPhone && isValidPhone(row.guestPhone) ? cleanPhone(row.guestPhone) : undefined;

        const presTimeStr = presNum === 1 ? '10:00' : presNum === 2 ? '14:00' : '18:00';

        await prisma.guestRecord.create({
          data: {
            guestListId:        guestList.id,
            presentationId:     pres[presNum].id,
            fullName:           row.fullName   || undefined,
            couponNumber:       row.couponNumber || undefined,
            phone,
            phone2,
            phone3,
            guestsCount:        toInt(row.guestsCount),
            pairsCount:         toInt(row.pairsCount),
            passportCount:      toInt(row.passportCount),
            age:                toInt(row.age),
            insteadOf:          row.insteadOf    || undefined,
            guestFullName:      row.guestFullName || undefined,
            guestPhone,
            leftStatus:         row.leftStatus  || undefined,
            leftReason:         row.leftReason  || undefined,
            notes:              row.notes ? row.notes.substring(0, 150) : undefined,
            presentationNumber: presNum,
            time:               row.time || presTimeStr,
          },
        });

        imported++;
      }

      await prisma.guestList.update({
        where: { id: guestList.id },
        data: { importedCount: imported, failedCount: skipped },
      });

      console.log(`  ${day}: ${imported} imported, ${skipped} skipped (total rows: ${rows.length})`);
      totalImported += imported;
      totalSkipped  += skipped;
    }
  }

  console.log(`\n✅ Import complete!`);
  console.log(`   Imported: ${totalImported}`);
  console.log(`   Skipped:  ${totalSkipped}`);
}

main()
  .catch(e => { console.error('❌ Import failed:', e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });

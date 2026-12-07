import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🧹 Cleaning database (keeping admin user + seed data)...');

  // 1. Sessions & audit
  await prisma.session.deleteMany({});
  await prisma.auditLog.deleteMany({});
  console.log('✅ Sessions & audit logs cleared');

  // 2. Wallet transfers → wallet txs (must be before wallets)
  await prisma.walletTransfer.deleteMany({});
  await prisma.walletTxImage.deleteMany({});
  await prisma.walletTx.deleteMany({});
  console.log('✅ Wallet transactions cleared');

  // 3. Contracts (cascades: items, banks, phones, schedules, files)
  await prisma.contract.deleteMany({});
  console.log('✅ Contracts cleared');

  // 4. Guest lists (cascades: guest_records)
  await prisma.guestList.deleteMany({});
  await prisma.guestImportLog.deleteMany({});
  console.log('✅ Guest lists cleared');

  // 5. Presentations (cascades: crew, summary)
  await prisma.presentationSummary.deleteMany({});
  await prisma.presentationCrew.deleteMany({});
  await prisma.presentation.deleteMany({});
  console.log('✅ Presentations cleared');

  // 6. Trip relations (crew, banks, companies)
  await prisma.tripCrew.deleteMany({});
  await prisma.tripBank.deleteMany({});
  await prisma.tripCompany.deleteMany({});
  console.log('✅ Trip relations cleared');

  // 7. Warehouse transactions & stock
  await prisma.transactionItem.deleteMany({});
  await prisma.transaction.deleteMany({});
  await prisma.stock.deleteMany({});
  console.log('✅ Warehouse transactions cleared');

  // 8. Trips (cascades: trip warehouses, trip wallets)
  await prisma.trip.deleteMany({});
  console.log('✅ Trips cleared');

  // 9. Personal warehouses & wallets (remaining, non-trip)
  await prisma.warehouse.deleteMany({});
  await prisma.walletBalance.deleteMany({});
  await prisma.wallet.deleteMany({});
  console.log('✅ Personal warehouses & wallets cleared');

  // 10. Directories
  await prisma.product.deleteMany({});
  await prisma.expenseType.deleteMany({});
  await prisma.venue.deleteMany({});
  await prisma.bank.deleteMany({});
  await prisma.company.deleteMany({});
  await prisma.presentationType.deleteMany({});
  console.log('✅ Directories cleared');

  // 11. Non-admin users (keep admin@slp.com)
  const ADMIN_EMAIL = 'admin@slp.com';
  await prisma.userContact.deleteMany({ where: { user: { email: { not: ADMIN_EMAIL } } } });
  await prisma.userLanguage.deleteMany({ where: { user: { email: { not: ADMIN_EMAIL } } } });
  await prisma.userCitizenship.deleteMany({ where: { user: { email: { not: ADMIN_EMAIL } } } });
  await prisma.userDocument.deleteMany({ where: { user: { email: { not: ADMIN_EMAIL } } } });
  await prisma.user.deleteMany({ where: { email: { not: ADMIN_EMAIL } } });
  console.log('✅ Non-admin users cleared');

  console.log('');
  console.log('🎉 Database cleaned! Kept:');
  console.log('  - Permissions & Roles (from seed)');
  console.log('  - Admin user: admin@slp.com');
}

main()
  .catch((e) => {
    console.error('❌ Cleanup failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

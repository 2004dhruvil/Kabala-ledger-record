import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  calculateBrokerageAmount,
  calculateDealValue,
  calculateQuantity,
  formatContractNumber,
  getFinancialYear,
} from "../src/lib/calculations";

const prisma = new PrismaClient();

const MEGHNA_HINDI_TERMS = `(१) आज दिन हमने हमारी दलाली में नीचे, लीखा सोदा लेवाल ओर बीकवाल की ओफर से किया है।
(२) सोदे की डीलीवरी लेने देने का शर्त बीकवाल ओर लेवाल दोनो पार्टीयो को मान्य है। (मंजुर है।)
(३) करारके मुताबीक सोदेकी डीलीवरी नही देने से व नही लेने से दोनो पार्टीयो एक दुसरे का नफा - नुकसान के लिए पूर्ण जवाबदार रहेंगे।
(४) हम सीर्फ सच्ची पार्टी की गवाही में रहेगे।
(५) संजोग के आधीन कीसी भी सोदा सेटलमेन्ट करना पडा तो दोनो पार्टीयोको सेटलमेन्ट की दलाली देना पडेगी।`;

const DEFAULT_HINDI_TERMS = MEGHNA_HINDI_TERMS;

async function main() {
  console.log("Seeding Broker Ledger database...");

  // 1. Settings
  await prisma.appSettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      fyStartMonth: 4,
      defaultRateUnit: "QUINTAL",
      defaultBrokerageBasis: "PERCENT",
      defaultBrokerageRate: 1.0,
      defaultBrokeragePayer: "SELLER",
      contractNoPattern: "{PREFIX}/{FY}/{SEQ}",
      seqPadding: 4,
      roundBrokerage: true,
      paymentModesJson: JSON.stringify(["CASH", "UPI", "BANK_TRANSFER", "CHEQUE"]),
      autoBackupEnabled: true,
    },
  });

  // 2. Four brokerage firms
const SHARED_FOOTER_TAGLINE =
  'डांगर, कणकी, राईस ब्रान्ड, केटलफुड, गेहु के फटक दलाल\n" भगवान लेने ओर देने वालेका भला करे "';

const firmDefs = [
    {
      id: "firm-meghna",
      name: "Meghna Brokers",
      codePrefix: "MB",
      topHeading: "|| श्री गणेशाय नमः ||",
      jurisdiction: "Subject to Bavla Jurisdiction",
      sisterConcern: "Sister Con. : Dalal Rameshkumar & Co.",
      address: "204, Chawla Elegance, Opp. Vaishali Society, Bavla, Ahmedabad-382220",
      phones: "Manish: 98245 13503 | Ashit: 98250 96907 | Jignesh: 98253 03165",
      gstNumber: "",
      panNumber: "",
      termsText: MEGHNA_HINDI_TERMS,
      footerTagline: SHARED_FOOTER_TAGLINE,
    },
    {
      id: "firm-meet",
      name: "Meet Brokers",
      codePrefix: "MEET",
      topHeading: "|| श्री गणेशाय नमः ||",
      jurisdiction: "Subject to Ahmedabad Jurisdiction",
      sisterConcern: "Sister Con. : Dalal Rameshkumar & Co.",
      address: "A/404, Saptak Flats, Judges Bungalows Road, Bodakdev, Ahmedabad-380054",
      phones: "Ashit: 98250 96907 | Jignesh: 98253 03165",
      gstNumber: "",
      panNumber: "",
      termsText: DEFAULT_HINDI_TERMS,
      footerTagline: SHARED_FOOTER_TAGLINE,
    },
    {
      id: "firm-pooja",
      name: "Pooja Canvassing",
      codePrefix: "PC",
      topHeading: "|| श्री गणेशाय नमः ||",
      jurisdiction: "",
      sisterConcern: "",
      address: "Rice Mill Road, Matar, Gujarat",
      phones: "+91 98250 33303",
      gstNumber: "",
      panNumber: "",
      termsText: DEFAULT_HINDI_TERMS,
      footerTagline: SHARED_FOOTER_TAGLINE,
    },
    {
      id: "firm-abhi",
      name: "Abhi Canvassing",
      codePrefix: "AC",
      topHeading: "",
      jurisdiction: "",
      sisterConcern: "Sister Con. : Dalal Rameshkumar & Co.",
      address: "161/1, Kabutarkhana, Kalupur, Ahmedabad-380 002",
      phones: "Jignesh: 98253 03165 | Ashit: 98250 96907 | Manish: 98245 13503",
      gstNumber: "",
      panNumber: "",
      termsText: DEFAULT_HINDI_TERMS,
      footerTagline: SHARED_FOOTER_TAGLINE,
    },
  ];

  const firmsToSync = new Set(["firm-meghna", "firm-meet", "firm-abhi"]);

  for (const f of firmDefs) {
    await prisma.firm.upsert({
      where: { id: f.id },
      update: firmsToSync.has(f.id)
        ? {
            name: f.name,
            topHeading: f.topHeading,
            jurisdiction: f.jurisdiction,
            sisterConcern: f.sisterConcern,
            address: f.address,
            phones: f.phones,
            termsText: f.termsText,
            footerTagline: f.footerTagline,
          }
        : {},
      create: f,
    });
  }

  // 3. Users (Owner + Staff)
  const ownerPass = await bcrypt.hash("owner123", 10);
  const staffPass = await bcrypt.hash("staff123", 10);

  const owner = await prisma.user.upsert({
    where: { username: "owner" },
    update: {},
    create: {
      name: "Rajeshbhai Patel (Owner)",
      username: "owner",
      passwordHash: ownerPass,
      role: "OWNER",
      preferredLang: "en",
      isActive: true,
    },
  });

  const staff = await prisma.user.upsert({
    where: { username: "staff" },
    update: {},
    create: {
      name: "Kiranbhai (Entry Staff)",
      username: "staff",
      passwordHash: staffPass,
      role: "STAFF",
      preferredLang: "gu",
      isActive: true,
    },
  });

  // Grant staff access to Meghna Brokers and Meet Broker
  for (const firmId of ["firm-meghna", "firm-meet"]) {
    await prisma.userFirmAccess.upsert({
      where: { userId_firmId: { userId: staff.id, firmId } },
      update: {},
      create: { userId: staff.id, firmId },
    });
  }

  // 4. Items
  const itemDefs = [
    { id: "item-dangar", nameEn: "Dangar (Paddy)", nameGu: "ડાંગર", nameHi: "धान", defaultRateUnit: "PER_20KG", defaultBhartiKg: 50 },
    { id: "item-kanki", nameEn: "Kanki (Broken Rice)", nameGu: "કણકી", nameHi: "कनकी", defaultRateUnit: "QUINTAL", defaultBhartiKg: 50 },
    { id: "item-boiled", nameEn: "Boiled Rice (Steam/Sella)", nameGu: "બાફેલા ચોખા", nameHi: "उबला चावल", defaultRateUnit: "QUINTAL", defaultBhartiKg: 50 },
    { id: "item-lemon", nameEn: "Lemon Rice", nameGu: "લેમન રાઇસ", nameHi: "लेमन राइस", defaultRateUnit: "QUINTAL", defaultBhartiKg: 50 },
    { id: "item-rejection", nameEn: "Rejection Rice", nameGu: "રિજેક્શન", nameHi: "रिजेक्शन", defaultRateUnit: "QUINTAL", defaultBhartiKg: 50 },
    { id: "item-sona", nameEn: "Sona Masoori / Gujarat-17", nameGu: "સોના મસૂરી / ગુજરાત-૧૭", nameHi: "सोना मसूरी", defaultRateUnit: "QUINTAL", defaultBhartiKg: 25 },
  ];

  for (const item of itemDefs) {
    await prisma.item.upsert({
      where: { id: item.id },
      update: {},
      create: item,
    });
  }

  // 5. Condition Templates
  const templateDefs = [
    {
      id: "tpl-exmill-15",
      title: "Ex-Mill / 15 Days Payment",
      bodyText: "Ex-Mill delivery. Payment within 15 days from dispatch. Bardana included.",
      sortOrder: 1,
    },
    {
      id: "tpl-cash-delivery",
      title: "Ready Delivery / Cash on Dispatch",
      bodyText: "Ready stock dispatch within 3 days. Payment RTGS/NEFT on bilty.",
      sortOrder: 2,
    },
    {
      id: "tpl-for-buyer",
      title: "FOR Destination / 7 Days",
      bodyText: "FOR buyer godown. Freight paid by buyer. Payment within 7 days of arrival.",
      sortOrder: 3,
    },
    {
      id: "tpl-gujarati-std",
      title: "ચોખ્ખો માલ / ૧૫ દિવસ ઉધાર",
      bodyText: "મિલ ડિલિવરી. માલ મળ્યા પછી ૧૫ દિવસમાં પેમેન્ટ. બારદાન સાથે.",
      sortOrder: 4,
    },
  ];

  for (const t of templateDefs) {
    await prisma.conditionTemplate.upsert({
      where: { id: t.id },
      update: {},
      create: t,
    });
  }

  // 6. Optional sample parties & deals (only when --samples flag is passed)
  const includeSamples = process.argv.includes("--samples");
  if (!includeSamples) {
    console.log("Seed completed (masters & users only; pass --samples for demo deals).");
    return;
  }

  // Sample Parties
  const partyDefs = [
    {
      id: "party-s1",
      name: "Shreeji Agro Rice Mill",
      city: "Bavla",
      contactPerson: "Maheshbhai Patel",
      phones: "98251 40001",
      partyTypeHint: "SELLER",
      notes: "Major boiled & kanki supplier",
    },
    {
      id: "party-s2",
      name: "Patel Pulse & Rice Industries",
      city: "Kheda",
      contactPerson: "Nileshbhai",
      phones: "98251 40002",
      partyTypeHint: "SELLER",
      notes: "Dangar & lemon rice mill",
    },
    {
      id: "party-s3",
      name: "ભવાની રાઇસ મિલ (Bhavani Rice Mill)",
      city: "Matar",
      contactPerson: "Harshadbhai",
      phones: "98251 40003",
      partyTypeHint: "SELLER",
      notes: "",
    },
    {
      id: "party-b1",
      name: "Ambica Grain Traders",
      city: "Ahmedabad",
      contactPerson: "Sureshbhai Shah",
      phones: "98252 50001",
      partyTypeHint: "BUYER",
      notes: "Regular buyer across all firms",
    },
    {
      id: "party-b2",
      name: "Khodiyar Kirana & Grain Depot",
      city: "Surat",
      contactPerson: "Rameshbhai Desai",
      phones: "98252 50002",
      partyTypeHint: "BUYER",
      notes: "",
    },
    {
      id: "party-b3",
      name: "લક્ષ્મી ટ્રેડિંગ કંપની (Laxmi Trading Co.)",
      city: "Vadodara",
      contactPerson: "Jigneshbhai",
      phones: "98252 50003",
      partyTypeHint: "BOTH",
      notes: "",
    },
  ];

  for (const p of partyDefs) {
    await prisma.party.upsert({
      where: { id: p.id },
      update: {},
      create: p,
    });
  }

  // 7. Sample Deals (only if none exist yet)
  const existingDeals = await prisma.deal.count();
  if (existingDeals === 0) {
    const today = new Date();
    const yesterday = new Date(today.getTime() - 86400000);
    const lastWeek = new Date(today.getTime() - 7 * 86400000);

    const sampleDeals = [
      {
        firmId: "firm-meghna",
        prefix: "MB",
        seq: 1,
        date: lastWeek,
        sellerId: "party-s1",
        buyerId: "party-b1",
        itemId: "item-boiled",
        bags: 400,
        bhartiKg: 50,
        rateUnit: "QUINTAL" as const,
        sellerRate: 3650,
        buyerRate: null as number | null,
        conditionText: "Ex-Mill delivery. Payment within 15 days from dispatch. Bardana included.",
        status: "DELIVERED",
        sentToSeller: true,
        sentToBuyer: true,
        payer: "SELLER" as const,
        brokerageBasis: "PERCENT" as const,
        brokerageRate: 1.0,
        paidAmount: 4000,
      },
      {
        firmId: "firm-meghna",
        prefix: "MB",
        seq: 2,
        date: yesterday,
        sellerId: "party-s2",
        buyerId: "party-b2",
        itemId: "item-kanki",
        bags: 300,
        bhartiKg: 50,
        rateUnit: "QUINTAL" as const,
        sellerRate: 2450,
        buyerRate: 2480,
        conditionText: "Ready stock dispatch within 3 days. Payment RTGS/NEFT on bilty.",
        status: "OPEN",
        sentToSeller: true,
        sentToBuyer: false,
        payer: "BOTH" as const,
        brokerageBasis: "PER_BAG" as const,
        brokerageRate: 10,
        paidAmount: 0,
      },
      {
        firmId: "firm-meet",
        prefix: "MEET",
        seq: 1,
        date: today,
        sellerId: "party-s3",
        buyerId: "party-b3",
        itemId: "item-dangar",
        bags: 500,
        bhartiKg: 50,
        rateUnit: "PER_20KG" as const,
        sellerRate: 480,
        buyerRate: null as number | null,
        conditionText: "મિલ ડિલિવરી. માલ મળ્યા પછી ૧૫ દિવસમાં પેમેન્ટ. બારદાન સાથે.",
        status: "OPEN",
        sentToSeller: true,
        sentToBuyer: true,
        payer: "BUYER" as const,
        brokerageBasis: "PER_QUINTAL" as const,
        brokerageRate: 20,
        paidAmount: 5000,
      },
      {
        firmId: "firm-pooja",
        prefix: "PC",
        seq: 1,
        date: today,
        sellerId: "party-s1",
        buyerId: "party-b2",
        itemId: "item-lemon",
        bags: 250,
        bhartiKg: 50,
        rateUnit: "QUINTAL" as const,
        sellerRate: 4100,
        buyerRate: null as number | null,
        conditionText: "FOR buyer godown. Freight paid by buyer. Payment within 7 days of arrival.",
        status: "SETTLED",
        sentToSeller: true,
        sentToBuyer: true,
        payer: "SELLER" as const,
        brokerageBasis: "PERCENT" as const,
        brokerageRate: 1.0,
        paidAmount: 5125,
      },
    ];

    for (const sd of sampleDeals) {
      const fy = getFinancialYear(sd.date, 4);
      const contractNo = formatContractNumber({
        pattern: "{PREFIX}/{FY}/{SEQ}",
        prefix: sd.prefix,
        financialYear: fy,
        seq: sd.seq,
        seqPadding: 4,
      });

      const { totalKg, totalQuintals } = calculateQuantity(sd.bags, sd.bhartiKg);
      const dealValue = calculateDealValue(totalKg, sd.sellerRate, sd.rateUnit);
      const buyerDealValue = sd.buyerRate
        ? calculateDealValue(totalKg, sd.buyerRate, sd.rateUnit)
        : null;

      await prisma.contractSequence.upsert({
        where: { firmId_financialYear: { firmId: sd.firmId, financialYear: fy } },
        update: { lastNumber: sd.seq },
        create: { firmId: sd.firmId, financialYear: fy, lastNumber: sd.seq },
      });

      const createdDeal = await prisma.deal.create({
        data: {
          firmId: sd.firmId,
          contractNo,
          contractSeq: sd.seq,
          financialYear: fy,
          date: sd.date,
          sellerId: sd.sellerId,
          buyerId: sd.buyerId,
          itemId: sd.itemId,
          bags: sd.bags,
          bhartiKg: sd.bhartiKg,
          totalKg,
          totalQuintals,
          rateUnit: sd.rateUnit,
          sellerRate: sd.sellerRate,
          buyerRate: sd.buyerRate,
          dealValue,
          buyerDealValue,
          conditionText: sd.conditionText,
          noteSentDate: sd.sentToSeller || sd.sentToBuyer ? sd.date : null,
          sentToSeller: sd.sentToSeller,
          sentToBuyer: sd.sentToBuyer,
          status: sd.status,
          remarks: "Sample seeded deal",
          createdById: owner.id,
          updatedById: owner.id,
        },
      });

      const roles: Array<"SELLER" | "BUYER"> =
        sd.payer === "BOTH" ? ["SELLER", "BUYER"] : [sd.payer];

      for (const role of roles) {
        const val = role === "BUYER" && buyerDealValue ? buyerDealValue : dealValue;
        const amountDue = calculateBrokerageAmount({
          basis: sd.brokerageBasis,
          rateValue: sd.brokerageRate,
          dealValue: val,
          bags: sd.bags,
          totalQuintals,
          roundToRupee: true,
        });

        const entry = await prisma.brokerageEntry.create({
          data: {
            dealId: createdDeal.id,
            payerPartyId: role === "SELLER" ? sd.sellerId : sd.buyerId,
            payerRole: role,
            basis: sd.brokerageBasis,
            rateValue: sd.brokerageRate,
            amountDue,
          },
        });

        if (sd.paidAmount > 0 && role === roles[0]) {
          await prisma.brokeragePayment.create({
            data: {
              entryId: entry.id,
              amount: sd.paidAmount,
              paymentDate: sd.date,
              mode: "UPI",
              referenceNo: "UTR-SEED-001",
              recordedById: owner.id,
            },
          });
        }
      }
    }
  }

  console.log("Seed completed successfully!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });


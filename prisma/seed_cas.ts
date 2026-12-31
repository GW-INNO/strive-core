// prisma/seed_cas.ts
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

const CAS_JOIN_FORM_CONFIG = {
    title: 'Request to Join CAS Archery Club',
    description:
        'Complete this quick form to submit your membership request. Our coaches will review and activate your account.',
    submitLabel: 'Submit Join Request',
    fields: [
        {
            name: 'phone',
            label: 'Phone / WhatsApp Number',
            type: 'tel',
            placeholder: '+94 77 123 4567',
            required: true,
            topLevel: true,
        },
        {
            name: 'experience',
            label: 'Archery Experience',
            type: 'select',
            required: true,
            options: ['Complete Beginner', 'Intermediate (Club / School)', 'Competitive / National'],
        },
        {
            name: 'bowDivision',
            label: 'Preferred Bow Division',
            type: 'select',
            required: false,
            options: ['Not Sure Yet', 'Recurve', 'Barebow', 'Compound'],
        },
        {
            name: 'notes',
            label: 'Additional Notes (Optional)',
            type: 'textarea',
            placeholder: 'Preferred training days, school/club name, or questions...',
            required: false,
        },
    ],
};

async function main() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
        throw new Error('DATABASE_URL is not set.');
    }

    const pool = new Pool({ connectionString });
    const adapter = new PrismaPg(pool);
    const prisma = new PrismaClient({ adapter });

    try {
        const existing = await prisma.tenant.findFirst({
            where: {
                OR: [{ slug: 'cas-archery-club' }, { domain: 'cas' }],
            },
        });

        if (existing) {
            console.log(`CAS tenant already exists: id=${existing.id}, name=${existing.name}`);
            return;
        }

        const tenant = await prisma.tenant.create({
            data: {
                name: 'CAS Archery Club',
                slug: 'cas-archery-club',
                domain: 'cas',
                themeConfig: {
                    primaryColor: '#C8102E',
                    logoUrl: 'https://archery-club-site-production.up.railway.app/logo.png',
                    initials: 'CAS',
                    themeMode: 'white',
                    fontFamily: 'sans',
                    radius: 0.5,
                    vertical: 'Archery',
                    location: 'Rajagiriya, Colombo',
                    sidebarTheme: 'default',
                },
                businessRules: {
                    allowTokenTopUps: false,
                    defaultCurrency: 'LKR',
                    tokenPrice: 0,
                    onlinePaymentsEnabled: false,
                    joinFormConfig: CAS_JOIN_FORM_CONFIG,
                },
            },
        });

        console.log(`Created CAS tenant successfully: id=${tenant.id}, slug=${tenant.slug}, domain=${tenant.domain}`);
    } finally {
        await prisma.$disconnect();
        await pool.end();
    }
}

main().catch((err) => {
    console.error('Failed to seed CAS tenant:', err);
    process.exit(1);
});

import './globals.css'
import dynamic from 'next/dynamic'
import SessionTimeout from '@/components/session-timeout'

const AiConcierge = dynamic(() => import('@/components/ai-concierge'))

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://siddhifarms.com'

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Siddhi Farms Resort and Water Park | Luxury Resort, Private Pool Villas & Farmstay',
    template: '%s | Siddhi Farms Resort and Water Park',
  },
  description: 'Book luxury private pool villas, water park day passes, cozy cottages, and day picnics at Siddhi Farms Resort and Water Park. Authentic farm-fresh meals, water slides, swimming pool, agro-tourism, and event celebrations.',
  keywords: [
    'Siddhi Farms Resort and Water Park',
    'Siddhi Farms',
    'Siddhi Farm Resort',
    'Siddhi Water Park',
    'Farmstay near Pune',
    'Farmstay near Mumbai',
    'Private pool villa farm resort',
    'Weekend getaway resort',
    'Agro tourism resort',
    'Day picnic farm resort',
  ],
  authors: [{ name: 'Siddhi Farms Resort and Water Park', url: SITE_URL }],
  creator: 'Siddhi Farms Resort and Water Park',
  publisher: 'Siddhi Farms Resort and Water Park',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: SITE_URL,
    siteName: 'Siddhi Farms Resort and Water Park',
    title: 'Siddhi Farms Resort and Water Park | Luxury Resort, Private Pool Villas & Water Park',
    description: 'Experience peace, private pool villas, thrilling water park slides, farm-fresh meals, and nature stays at Siddhi Farms Resort and Water Park.',
    images: [
      {
        url: '/siddhi-logo.jpg',
        width: 1200,
        height: 630,
        alt: 'Siddhi Farms Resort and Water Park Entrance and Villas',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Siddhi Farms Resort and Water Park | Luxury Nature Resort & Private Pool Villas',
    description: 'Book your relaxing countryside stay, water park fun, and celebrations at Siddhi Farms Resort and Water Park.',
    images: ['/siddhi-logo.jpg'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  icons: {
    icon: [
      { url: '/logo.svg', type: 'image/svg+xml' },
      { url: '/siddhi-logo.jpg', type: 'image/jpeg' },
      { url: '/icon.png' },
    ],
    shortcut: '/favicon.ico',
    apple: '/siddhi-logo.jpg',
  },
  manifest: '/manifest.json',
}

// JSON-LD Structured Data for Google Knowledge Graph & Local SEO
const structuredData = {
  '@context': 'https://schema.org',
  '@type': 'Resort',
  name: 'Siddhi Farms Resort and Water Park',
  alternateName: ['Siddhi Farms Resort & Water Park', 'Siddhi Farms & Resort', 'Siddhi Farmstay'],
  url: SITE_URL,
  logo: `${SITE_URL}/siddhi-logo.jpg`,
  image: `${SITE_URL}/siddhi-logo.jpg`,
  description: 'A peaceful farm resort and water park offering private pool villas, cottages, thrilling water slides, and authentic farm dining.',
  priceRange: '₹₹ - ₹₹₹',
  address: {
    '@type': 'PostalAddress',
    addressLocality: 'Maharashtra',
    addressCountry: 'IN',
  },
  amenityFeature: [
    { '@type': 'LocationFeatureSpecification', name: 'Swimming Pool', value: true },
    { '@type': 'LocationFeatureSpecification', name: 'Private Pool Villa', value: true },
    { '@type': 'LocationFeatureSpecification', name: 'Farm Fresh Food', value: true },
    { '@type': 'LocationFeatureSpecification', name: 'Kids Play Area', value: true },
    { '@type': 'LocationFeatureSpecification', name: 'Free Parking', value: true },
  ],
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&family=Playfair+Display:ital,wght@0,400;0,500;1,400;1,500&display=swap"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
      </head>
      <body>
        {children}
        <AiConcierge />
        <SessionTimeout />
      </body>
    </html>
  )
}
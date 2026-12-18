import { z } from 'zod'

export const MAX_PHOTO_COUNT = 6
export const MAX_PHOTO_SIZE = 10 * 1024 * 1024

export const ACCEPTED_PHOTO_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const

export const ALT_TEXT_GUIDANCE = 'How would you describe this image to someone you are speaking to over the phone?'

export const DAYS = [
  { day: 0, label: 'Sunday' },
  { day: 1, label: 'Monday' },
  { day: 2, label: 'Tuesday' },
  { day: 3, label: 'Wednesday' },
  { day: 4, label: 'Thursday' },
  { day: 5, label: 'Friday' },
  { day: 6, label: 'Saturday' },
] as const

export const PLACE_TYPES = [
  { value: 'restaurant', label: 'Restaurant' },
  { value: 'cafe', label: 'Cafe' },
  { value: 'bakery', label: 'Bakery' },
  { value: 'bar-pub', label: 'Bar or pub' },
  { value: 'food-truck', label: 'Food truck' },
  { value: 'market', label: 'Market' },
  { value: 'farm-stand', label: 'Farm stand' },
] as const

export const CUISINES = [
  { value: 'american', label: 'American' },
  { value: 'chinese', label: 'Chinese' },
  { value: 'french', label: 'French' },
  { value: 'indian', label: 'Indian' },
  { value: 'italian', label: 'Italian' },
  { value: 'japanese', label: 'Japanese' },
  { value: 'korean', label: 'Korean' },
  { value: 'mediterranean', label: 'Mediterranean' },
  { value: 'mexican', label: 'Mexican' },
  { value: 'seafood', label: 'Seafood' },
  { value: 'thai', label: 'Thai' },
  { value: 'vietnamese', label: 'Vietnamese' },
] as const

export const PHOTO_PERMISSION = 'I took these photos or have permission to share them, and I give Maine Food Map permission to display them.'

const webAddress = z.string().trim().max(500).refine((value) => {
  if (!value)
    return true
  try {
    const url = new URL(value)
    return ['https:', 'http:'].includes(url.protocol) && !!url.hostname && !url.username && !url.password
  }
  catch { return false }
}, 'Enter a full link starting with https:// or http://.')

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const hour = z.object({
  day: z.number().int().min(0).max(6),
  status: z.enum(['unknown', 'closed', 'open']),
  open: z.string().max(5),
  close: z.string().max(5),
}).refine(row => row.status !== 'open' || (time.safeParse(row.open).success && time.safeParse(row.close).success && row.open !== row.close), 'Enter different opening and closing times.')

export const placeSubmissionSchema = z.object({
  title: z.string().trim().min(1, 'Enter the place name.').max(150),
  description: z.string().trim().max(2000),
  streetAddress: z.string().trim().min(1, 'Enter a street address or location.').max(200),
  city: z.string().trim().min(1, 'Enter a Maine town.').max(100),
  postalCode: z.string().trim().regex(/^(?:04\d{3})?$/, 'Enter a five-digit Maine ZIP code.'),
  website: webAddress,
  phone: z.string().trim().max(40),
  placeTypes: z.array(z.string().refine(value => PLACE_TYPES.some(item => item.value === value))).min(1, 'Choose at least one place type.').max(PLACE_TYPES.length),
  cuisines: z.array(z.string().refine(value => CUISINES.some(item => item.value === value))).max(CUISINES.length),
  tags: z.array(z.string().trim().min(1).max(60)).max(15),
  hours: z.array(hour).length(7).refine(rows => rows.every((row, index) => row.day === index)),
})

export type PlaceSuggestion = z.infer<typeof placeSubmissionSchema>
export type PlaceSubmissionHour = PlaceSuggestion['hours'][number]

export function createDefaultSubmissionValues(): PlaceSuggestion {
  return {
    title: '',
    description: '',
    streetAddress: '',
    city: '',
    postalCode: '',
    website: '',
    phone: '',
    placeTypes: [],
    cuisines: [],
    tags: [],
    hours: DAYS.map(({ day }) => ({ day, status: 'unknown', open: '09:00', close: '17:00' })),
  }
}

export const photoCreditSchema = z.object({
  name: z.string().trim().max(100),
  link: webAddress,
})

export function creditLabel({ name, link }: z.infer<typeof photoCreditSchema>) {
  if (name || !link)
    return name
  const url = new URL(link)
  const host = url.hostname.replace(/^www\./, '')
  const handle = url.pathname.match(/^\/([\w.]+)\/?$/)?.[1]
  return host === 'instagram.com' && handle ? `@${handle}` : host
}

export const contributionSchema = z.object({
  target: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('existing'), slug: z.string().trim().min(1).max(250) }),
    z.object({ kind: z.literal('new'), place: placeSubmissionSchema }),
  ]),
  email: z.union([z.literal(''), z.email().max(254)]),
  credit: photoCreditSchema,
  grantsUsageRights: z.boolean(),
  photos: z.array(z.object({ altText: z.string().trim().max(500) })).max(MAX_PHOTO_COUNT),
}).superRefine((data, ctx) => {
  if (data.target.kind === 'existing' && !data.photos.length)
    ctx.addIssue({ code: 'custom', message: 'Choose at least one photo.' })
  if (data.photos.length && !data.grantsUsageRights)
    ctx.addIssue({ code: 'custom', message: 'Confirm that you can share these photos.' })
})

export type Contribution = z.infer<typeof contributionSchema>
export interface SubmittedPhoto { id: string, altText: string }

export const reviewSchema = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('reject'), id: z.uuid() }),
  z.object({
    decision: z.literal('approve'),
    id: z.uuid(),
    photos: z.array(z.object({ id: z.uuid(), altText: z.string().trim().min(1).max(500) })).max(MAX_PHOTO_COUNT),
    pin: z.object({
      latitude: z.number().min(42.9).max(47.5),
      longitude: z.number().min(-71.2).max(-66.8),
    }).optional(),
  }),
])
export type Review = z.infer<typeof reviewSchema>

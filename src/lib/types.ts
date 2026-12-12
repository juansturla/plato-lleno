// Rows as the database returns them. Keep in sync with supabase/migrations.
export type Role = 'shelter' | 'adopter'
export type Profile = { id: string; role: Role; name: string }
export type ShelterStatus = 'pending' | 'approved' | 'rejected' | 'suspended'
export type Shelter = {
  id: string; name: string; barrio: string; description: string; phone: string; created_at: string; has_feeder: boolean
  /** It connected Mercado Pago. */
  accepts_donations: boolean
  /** Its Twitch channel, proven by signing in with Twitch, and since when it is live (null: offline). */
  twitch_login: string | null; live_since: string | null
  /** Only an admin changes these. review_note explains a rejection or suspension. */
  status: ShelterStatus; review_note: string | null
}
/** What an admin checks before approving. Only the owner and admins can read it. */
export type ShelterDetails = { shelter_id: string; contact_name: string; address: string; links: string; cuit: string }
export type Species = 'dog' | 'cat' | 'other'
/** in_process: the shelter is talking to someone; people can still apply. */
export type PetStatus = 'available' | 'in_process' | 'in_treatment' | 'adopted'
export type Pet = {
  id: string; shelter_id: string; name: string; species: Species; sex: 'female' | 'male' | 'unknown'
  age: string; size: 'small' | 'medium' | 'large'; status: PetStatus; story: string
  photo_url: string | null; daily_portions: number; created_at: string; archived_at: string | null
}
/** `has_feeder` is kept by the database (a device is registered). Select shelter columns by name: owner_id is private. */
export type PetWithShelter = Pet & { shelters: Pick<Shelter, 'id' | 'name' | 'barrio' | 'phone' | 'has_feeder'> & Partial<Pick<Shelter, 'accepts_donations' | 'twitch_login' | 'live_since'>> }
export type FeedingStatus = 'pending' | 'dispensing' | 'done' | 'failed'
export type Feeding = { id: string; pet_id: string; donor_name: string; source: 'donation' | 'schedule' | 'twitch'; status: FeedingStatus; created_at: string; done_at: string | null }
export type Donation = {
  id: string; pet_id: string | null; shelter_id: string; donor_name: string; amount: number; outcome: 'feeding' | 'fund'; created_at: string
  /** Only `approved` counts: the others wait for, or undo, the payment. */
  status: 'pending' | 'approved' | 'failed' | 'refunded' | 'charged_back'; purpose: 'food' | 'general'; fee_amount: number
}
export type RequestStatus = 'pending' | 'accepted' | 'rejected' | 'withdrawn'
export type AdoptionRequest = {
  id: string; pet_id: string; applicant_id: string; applicant_name: string; phone: string
  housing: string; message: string; status: RequestStatus; created_at: string
}
export type DonateResult = { outcome: 'feeding' | 'fund'; feeding_id: string | null }

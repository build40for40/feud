/** Pictures for danger board answers, which are square, and for whole rounds, which keep their own shape. A game only holds their ids. The room keeps the pictures beside it. */

/** Across, and down, for an answer. */
export const PICTURE_SIZE = 480
/** The longer side of a round's picture, which gets the board to itself. */
export const ROUND_PICTURE_SIZE = 1080
export const MAX_PICTURE_BYTES = 400_000
export const MAX_PICTURES = 200

/** Long and random, because knowing one is all it takes to fetch the picture. */
export const newPictureId = () => crypto.randomUUID().replace(/-/g, '')
export const isPictureId = (id: unknown): id is string => typeof id === 'string' && /^[0-9a-f]{32}$/.test(id)

/** The picture from whatever the host's page sent, if it really is one. */
export function keepPicture(raw: unknown): { picture?: string } {
  const { picture } = (raw ?? {}) as { picture?: unknown }
  return isPictureId(picture) ? { picture } : {}
}

/** Pages only ever send JPEGs, so anything else is somebody poking about. */
export const isJpeg = (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff

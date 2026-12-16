/** Square pictures for danger board answers. A game only holds their ids. The room keeps the pictures beside it. */

/** Across, and down. */
export const PICTURE_SIZE = 480
export const MAX_PICTURE_BYTES = 400_000
export const MAX_PICTURES = 200

/** Long and random, because knowing one is all it takes to fetch the picture. */
export const newPictureId = () => crypto.randomUUID().replace(/-/g, '')
export const isPictureId = (id: unknown): id is string => typeof id === 'string' && /^[0-9a-f]{32}$/.test(id)

/** Pages only ever send JPEGs, so anything else is somebody poking about. */
export const isJpeg = (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff

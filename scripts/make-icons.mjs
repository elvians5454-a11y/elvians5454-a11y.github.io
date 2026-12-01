import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = readFileSync(join(root, 'public/icon-source.svg'))
const maskable = readFileSync(join(root, 'public/icon-maskable.svg'))

await sharp(source).resize(192, 192).png().toFile(join(root, 'public/pwa-192.png'))
await sharp(source).resize(512, 512).png().toFile(join(root, 'public/pwa-512.png'))
await sharp(source).resize(180, 180).png().toFile(join(root, 'public/apple-touch-icon.png'))
await sharp(maskable).resize(512, 512).png().toFile(join(root, 'public/pwa-maskable-512.png'))

import express from 'express'
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
const port = Number(process.env.PORT || 4176)
const storageFile = path.join(__dirname, 'data', 'wishes.json')

app.disable('x-powered-by')
app.use(express.json({ limit: '64kb' }))

async function readWishes() {
  try {
    const data = await fs.readFile(storageFile, 'utf8')
    const parsed = JSON.parse(data)
    return Array.isArray(parsed.wishes) ? parsed.wishes : []
  } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }
}

async function writeWish(wish) {
  await fs.mkdir(path.dirname(storageFile), { recursive: true })
  const wishes = await readWishes()
  wishes.push(wish)
  await fs.writeFile(storageFile, JSON.stringify({ wishes }, null, 2), 'utf8')
  return wish
}

async function updateWish(id, recipientName, senderName, editToken, ipAddress) {
  const wishes = await readWishes()
  const index = wishes.findIndex(
    (wish) => wish.id === id && wish.editToken === editToken,
  )
  if (index === -1) return null

  wishes[index] = {
    ...wishes[index],
    recipientName,
    senderName,
    ipAddress,
    updatedAt: new Date().toISOString(),
  }
  await fs.writeFile(storageFile, JSON.stringify({ wishes }, null, 2), 'utf8')
  return wishes[index]
}

function validateNames(body) {
  const recipientName =
    typeof body.recipientName === 'string' ? body.recipientName.trim() : ''
  const senderName =
    typeof body.senderName === 'string' ? body.senderName.trim() : ''
  if (!recipientName || recipientName.length > 32) {
    return { error: 'Their name is required and must be 32 characters or fewer.' }
  }
  if (!senderName || senderName.length > 32) {
    return { error: 'Your name is required and must be 32 characters or fewer.' }
  }
  return { recipientName, senderName }
}

function getIpAddress(request) {
  const forwarded = request.headers['x-forwarded-for']
  if (typeof forwarded === 'string' && forwarded) {
    return forwarded.split(',')[0].trim().slice(0, 45)
  }
  return (request.ip || request.socket?.remoteAddress || 'unknown').slice(0, 45)
}

app.get('/api/wishes/:id', async (request, response, next) => {
  try {
    const wishes = await readWishes()
    const wish = wishes.find((item) => item.id === request.params.id)
    if (!wish) {
      response.status(404).json({ error: 'Wish not found.' })
      return
    }
    response.json({
      id: wish.id,
      recipientName: wish.recipientName,
      senderName: wish.senderName,
    })
  } catch (error) {
    next(error)
  }
})

app.post('/api/wishes', async (request, response, next) => {
  const names = validateNames(request.body)
  if (names.error) {
    response.status(400).json({ error: names.error })
    return
  }

  try {
    const wish = await writeWish({
      id: crypto.randomBytes(8).toString('hex'),
      recipientName: names.recipientName,
      senderName: names.senderName,
      ipAddress: getIpAddress(request),
      editToken: crypto.randomBytes(16).toString('hex'),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })
    response.status(201).json({
      id: wish.id,
      editToken: wish.editToken,
      recipientName: wish.recipientName,
      senderName: wish.senderName,
    })
  } catch (error) {
    next(error)
  }
})

app.put('/api/wishes/:id', async (request, response, next) => {
  const names = validateNames(request.body)
  if (names.error) {
    response.status(400).json({ error: names.error })
    return
  }
  const editToken =
    typeof request.body.editToken === 'string' ? request.body.editToken.trim() : ''

  try {
    const wish = await updateWish(
      request.params.id,
      names.recipientName,
      names.senderName,
      editToken,
      getIpAddress(request),
    )
    if (!wish) {
      response.status(403).json({ error: 'You cannot edit this wish.' })
      return
    }
    response.json({
      id: wish.id,
      recipientName: wish.recipientName,
      senderName: wish.senderName,
    })
  } catch (error) {
    next(error)
  }
})

app.use('/data', (_request, response) => {
  response.status(403).json({ error: 'Direct wish storage access is disabled.' })
})

if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, 'dist')))
  app.get('*', (_request, response) => {
    response.sendFile(path.join(__dirname, 'dist', 'index.html'))
  })
} else {
  const { createServer: createViteServer } = await import('vite')
  const vite = await createViteServer({
    root: __dirname,
    server: { middlewareMode: true },
    appType: 'spa',
  })
  app.use(vite.middlewares)
}

app.use((error, _request, response, _next) => {
  console.error('Wish API failed:', error)
  response.status(500).json({ error: 'Could not store the wish.' })
})

app.listen(port, '127.0.0.1', () => {
  console.log(`Happy New Year wish website: http://127.0.0.1:${port}`)
})

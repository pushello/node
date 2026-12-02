/* Copyright 2013 - 2026 Waiterio LLC */
import crypto from 'node:crypto'

const ASSERTION_PREFIX = 'pushello-device-user-v1'
const DEFAULT_TTL_SECONDS = 120
const MAX_TTL_SECONDS = 300
const MAX_CLOCK_SKEW_SECONDS = 30

function requiredString(value, name) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`${name} is required`)
  }

  return value
}

function signatureFor(secret, payloadPart) {
  return crypto
    .createHmac('sha256', secret)
    .update(`${ASSERTION_PREFIX}.${payloadPart}`)
    .digest()
}

export function createDeviceUserBindingAssertion({
  deviceId,
  nonce = crypto.randomBytes(16).toString('base64url'),
  now = Date.now(),
  projectId,
  secret,
  ttlSeconds = DEFAULT_TTL_SECONDS,
  userId,
}) {
  requiredString(secret, 'secret')
  requiredString(projectId, 'projectId')
  requiredString(deviceId, 'deviceId')
  requiredString(userId, 'userId')
  requiredString(nonce, 'nonce')

  if (
    !Number.isInteger(ttlSeconds) ||
    ttlSeconds < 1 ||
    ttlSeconds > MAX_TTL_SECONDS
  ) {
    throw new Error(`ttlSeconds must be between 1 and ${MAX_TTL_SECONDS}`)
  }

  const issuedAt = Math.floor(now)
  const payload = {
    version: 1,
    projectId,
    deviceId,
    userId,
    nonce,
    issuedAt,
    expiresAt: issuedAt + ttlSeconds * 1000,
  }
  const payloadPart = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const signaturePart = signatureFor(secret, payloadPart).toString('base64url')
  const assertion = `${ASSERTION_PREFIX}.${payloadPart}.${signaturePart}`

  return {
    assertion,
    bindingId: crypto
      .createHash('sha256')
      .update(assertion)
      .digest('base64url'),
    bindingIssuedAt: issuedAt,
    expiresAt: payload.expiresAt,
  }
}

export function verifyDeviceUserBindingAssertion({
  assertion,
  deviceId,
  now = Date.now(),
  projectId,
  secret,
  userId,
}) {
  requiredString(secret, 'secret')
  requiredString(projectId, 'projectId')
  requiredString(deviceId, 'deviceId')
  requiredString(userId, 'userId')

  if (typeof assertion !== 'string' || assertion.length > 4096) return null

  const parts = assertion.split('.')
  if (parts.length !== 3 || parts[0] !== ASSERTION_PREFIX) return null

  const [, payloadPart, signaturePart] = parts
  if (
    !/^[A-Za-z0-9_-]+$/u.test(payloadPart) ||
    !/^[A-Za-z0-9_-]{43}$/u.test(signaturePart)
  ) {
    return null
  }
  let receivedSignature
  let payload

  try {
    receivedSignature = Buffer.from(signaturePart, 'base64url')
    const payloadBytes = Buffer.from(payloadPart, 'base64url')
    if (
      payloadBytes.toString('base64url') !== payloadPart ||
      receivedSignature.toString('base64url') !== signaturePart
    ) {
      return null
    }
    payload = JSON.parse(payloadBytes.toString('utf8'))
  } catch {
    return null
  }

  const expectedSignature = signatureFor(secret, payloadPart)
  if (
    receivedSignature.length !== expectedSignature.length ||
    !crypto.timingSafeEqual(receivedSignature, expectedSignature)
  ) {
    return null
  }

  const nowMilliseconds = Math.floor(now)
  if (
    payload?.version !== 1 ||
    payload.projectId !== projectId ||
    payload.deviceId !== deviceId ||
    payload.userId !== userId ||
    (payload.nonce !== undefined &&
      (typeof payload.nonce !== 'string' || !payload.nonce)) ||
    !Number.isInteger(payload.issuedAt) ||
    !Number.isInteger(payload.expiresAt) ||
    payload.issuedAt > nowMilliseconds + MAX_CLOCK_SKEW_SECONDS * 1000 ||
    payload.expiresAt <= nowMilliseconds ||
    payload.expiresAt <= payload.issuedAt ||
    payload.expiresAt - payload.issuedAt > MAX_TTL_SECONDS * 1000
  ) {
    return null
  }

  return payload
}

export {
  ASSERTION_PREFIX,
  DEFAULT_TTL_SECONDS,
  MAX_CLOCK_SKEW_SECONDS,
  MAX_TTL_SECONDS,
}

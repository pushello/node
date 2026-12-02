/* Copyright 2013 - 2024 Waiterio LLC */
import { createDeviceUserBindingAssertion } from './deviceUserBindingAssertion.js'

export default class Pushello {
  // `apiKey` is the secret of an API key made in the Pushello dashboard, with
  // the `notifications:write` scope to publish; it travels as HTTP Basic.
  // `secret` is a project's private publish secret, which the monorepo's own
  // products hold, sent as a Bearer token; binding a device to a user and
  // signing a binding assertion need it. A `key` option, which once signed
  // Pusher-style requests, is still kept on the client, where the products'
  // own tests read it back, and is otherwise unused.
  constructor(options = {}) {
    if (!options.projectId) {
      throw new Error('projectId is required')
    }

    if (!options.apiKey && !options.secret) {
      throw new Error('apiKey or secret is required')
    }

    this.projectId = options.projectId
    this.apiKey = options.apiKey
    this.key = options.key
    this.secret = options.secret
    this.host = options.host || 'api.pushello.com'
    this.useTLS = options.useTLS !== undefined ? options.useTLS : true
    this.port = options.port || (this.useTLS ? 443 : 80)
    this.timeout = options.timeout || 5000
  }

  get baseUrl() {
    let protocol = this.useTLS ? 'https' : 'http'
    let portSuffix =
      (this.useTLS && this.port === 443) || (!this.useTLS && this.port === 80)
        ? ''
        : `:${this.port}`

    return `${protocol}://${this.host}${portSuffix}`
  }

  async publishToInterests(interests, publishBody) {
    if (!interests || !Array.isArray(interests) || interests.length === 0) {
      throw new Error('interests must be a non-empty array')
    }

    if (interests.length > 100) {
      throw new Error('Cannot publish to more than 100 interests at once')
    }

    let path = `/api/projects/${this.projectId}/notifications/publish`
    let body = { interests, ...publishBody }

    return this.notificationRequest('POST', path, body)
  }

  async publishToUsers(users, publishBody) {
    if (!users || !Array.isArray(users) || users.length === 0) {
      throw new Error('users must be a non-empty array')
    }

    if (users.length > 1000) {
      throw new Error('Cannot publish to more than 1000 users at once')
    }

    let path = `/api/projects/${this.projectId}/notifications/publish`
    let body = { users, ...publishBody }

    return this.notificationRequest('POST', path, body)
  }

  async publishToVerifiedUsers(users, publishBody) {
    if (!users || !Array.isArray(users) || users.length === 0) {
      throw new Error('users must be a non-empty array')
    }

    if (users.length > 1000) {
      throw new Error('Cannot publish to more than 1000 users at once')
    }

    let path = `/api/projects/${this.projectId}/notifications/publish`
    let body = { verifiedUsers: users, ...publishBody }

    return this.notificationRequest('POST', path, body)
  }

  async publishToVerifiedDevice(deviceId, userId, publishBody) {
    if (!deviceId || !userId) {
      throw new Error('deviceId and userId are required')
    }
    // A distinct target fails closed on older servers instead of silently
    // ignoring a device filter and notifying every device belonging to a user.
    return this.notificationRequest(
      'POST',
      `/api/projects/${this.projectId}/notifications/publish`,
      { ...publishBody, verifiedDevice: { deviceId, userId } },
    )
  }

  // Server-authenticated device identity binding. Product apps register the OS
  // token anonymously, then call their own authenticated API; that server
  // derives the userId from its verified session and invokes this method with
  // the Pushello project secret.
  async bindDeviceUser(deviceId, userId, registrationVersion) {
    if (!deviceId) throw new Error('deviceId is required')
    if (!userId) throw new Error('userId is required')
    if (!Number.isSafeInteger(registrationVersion) || registrationVersion < 1) {
      throw new Error('registrationVersion must be a positive safe integer')
    }

    let path = `/api/projects/${encodeURIComponent(
      this.projectId,
    )}/devices/${encodeURIComponent(deviceId)}/user`

    return this.notificationRequest('PUT', path, {
      registrationVersion,
      userId,
    })
  }

  // expectedUserId makes logout compare-and-unset: a delayed request cannot
  // detach a device that has since been rebound to another account. An omitted
  // version is the retained-client migration path; the protected server still
  // increments whichever generation it atomically matches.
  async unbindDeviceUser(deviceId, expectedUserId, registrationVersion) {
    if (!deviceId) throw new Error('deviceId is required')
    if (!expectedUserId) throw new Error('expectedUserId is required')
    if (
      registrationVersion !== undefined &&
      (!Number.isSafeInteger(registrationVersion) || registrationVersion < 1)
    ) {
      throw new Error('registrationVersion must be a positive safe integer')
    }

    let path = `/api/projects/${encodeURIComponent(
      this.projectId,
    )}/devices/${encodeURIComponent(deviceId)}/user`

    return this.notificationRequest('DELETE', path, {
      expectedUserId,
      ...(registrationVersion === undefined ? {} : { registrationVersion }),
    })
  }

  createDeviceUserBindingAssertion({ deviceId, ttlSeconds, userId }) {
    return createDeviceUserBindingAssertion({
      deviceId,
      projectId: this.projectId,
      secret: this.secret,
      ttlSeconds,
      userId,
    })
  }

  async notificationRequest(method, path, body) {
    let url = `${this.baseUrl}${path}`
    let bodyString = JSON.stringify(body)

    let fetchOptions = {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: this.apiKey
          ? `Basic ${Buffer.from(this.apiKey).toString('base64')}`
          : `Bearer ${this.secret}`,
      },
      signal: AbortSignal.timeout(this.timeout),
    }

    if (method !== 'GET' && method !== 'HEAD') {
      fetchOptions.body = bodyString
    }

    let response = await fetch(url, fetchOptions)

    if (!response.ok) {
      let errorBody = await response.text()
      let error = new Error(
        `Unexpected status code ${response.status}: ${errorBody}`,
      )
      error.status = response.status
      error.body = errorBody
      throw error
    }

    let contentType = response.headers.get('content-type')

    if (contentType && contentType.includes('application/json')) {
      return response.json()
    }

    return response.text()
  }
}

export {
  createDeviceUserBindingAssertion,
  verifyDeviceUserBindingAssertion,
} from './deviceUserBindingAssertion.js'

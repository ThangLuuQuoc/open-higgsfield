import { lookup } from "node:dns"
import http, { type IncomingMessage } from "node:http"
import https from "node:https"
import { BlockList, isIP, type LookupFunction } from "node:net"
import { pipeline, type Readable } from "node:stream"
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib"

/** An address that will not be read, or that did not answer properly. */
export class WebError extends Error {}

const MAX_REDIRECTS = 5

/** Everything in IPv4 that is not a public host: https://www.iana.org/assignments/iana-ipv4-special-registry */
const RESERVED_V4 = new BlockList()
for (const range of [
  "0.0.0.0/8",
  "10.0.0.0/8",
  "100.64.0.0/10",
  "127.0.0.0/8",
  "169.254.0.0/16",
  "172.16.0.0/12",
  "192.0.0.0/24",
  "192.0.2.0/24",
  "192.88.99.0/24",
  "192.168.0.0/16",
  "198.18.0.0/15",
  "198.51.100.0/24",
  "203.0.113.0/24",
  "224.0.0.0/4",
  "240.0.0.0/4",
]) {
  const [network, prefix] = range.split("/")
  RESERVED_V4.addSubnet(network, Number(prefix), "ipv4")
}

/** Public IPv6 hosts are all in here… */
const GLOBAL_V6 = new BlockList()
GLOBAL_V6.addSubnet("2000::", 3, "ipv6")
/** …except these, some of which carry an IPv4 address inside. */
const RESERVED_V6 = new BlockList()
RESERVED_V6.addSubnet("2001::", 23, "ipv6")
RESERVED_V6.addSubnet("2001:db8::", 32, "ipv6")
RESERVED_V6.addSubnet("2002::", 16, "ipv6")
RESERVED_V6.addSubnet("3fff::", 20, "ipv6")

export function isPublicAddress(address: string) {
  switch (isIP(address)) {
    case 4:
      return !RESERVED_V4.check(address, "ipv4")
    case 6:
      return (
        GLOBAL_V6.check(address, "ipv6") && !RESERVED_V6.check(address, "ipv6")
      )
    default:
      return false
  }
}

/**
 * Looks a host up for the connection itself, so the address that was checked
 * is the one connected to: a second lookup could answer something else.
 */
const lookupPublic: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "")
    if (
      addresses.length === 0 ||
      !addresses.every(({ address }) => isPublicAddress(address))
    ) {
      return callback(new WebError("Not a public address."), "")
    }
    if (options.all) return callback(null, addresses)
    callback(null, addresses[0].address, addresses[0].family)
  })
}

function open(url: URL, accept: string, signal: AbortSignal) {
  // Node connects to an address written as numbers without looking it up.
  const host = url.hostname.replace(/^\[|\]$/g, "")
  const web = url.protocol === "https:" || url.protocol === "http:"
  // `port` is empty for the usual one.
  if (!web || url.port || (isIP(host) && !isPublicAddress(host))) {
    throw new WebError("Not a public address.")
  }

  return new Promise<IncomingMessage>((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http
    client
      .get(
        url,
        {
          // A connection of its own: a shared one may have been opened by
          // code that is allowed to reach private hosts.
          agent: false,
          lookup: lookupPublic,
          signal,
          headers: {
            accept,
            "accept-encoding": "gzip, br",
            "accept-language": "vi,en;q=0.8",
            "user-agent": "Mozilla/5.0 (compatible; LinkPreview/1.0)",
          },
        },
        resolve
      )
      .on("error", reject)
  })
}

const DECODERS: Record<string, () => NodeJS.ReadWriteStream> = {
  gzip: createGunzip,
  br: createBrotliDecompress,
  deflate: createInflate,
}

/** Reads a body, counting what it unpacks to and not what was sent. */
async function readBody(
  response: IncomingMessage,
  maxBytes: number,
  cut: boolean
) {
  const decoder = DECODERS[response.headers["content-encoding"] ?? ""]
  const body = decoder
    ? // Whatever goes wrong comes out of the loop below as well.
      (pipeline(response, decoder(), () => {}) as unknown as Readable)
    : response

  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of body) {
    chunks.push(chunk)
    size += chunk.length
    if (size > maxBytes) {
      if (!cut) throw new WebError("Too large.")
      break
    }
  }
  return Buffer.concat(chunks).subarray(0, maxBytes)
}

/**
 * Reads an address a member gave us. Only public hosts on the usual ports are
 * reached, at every redirect too: this runs inside our own network, where
 * other things answer.
 */
export async function readWeb(
  link: URL,
  {
    accept,
    maxBytes,
    cut = false,
    signal,
  }: {
    accept: string
    maxBytes: number
    /** Keep the start of something larger instead of refusing it. */
    cut?: boolean
    signal: AbortSignal
  }
) {
  let url = link
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const response = await open(url, accept, signal)
    try {
      const { statusCode: status = 0, headers } = response
      if (status >= 300 && status < 400 && headers.location) {
        if (!URL.canParse(headers.location, url)) break
        url = new URL(headers.location, url)
        continue
      }
      const type = headers["content-type"] ?? ""
      return {
        url,
        status,
        type,
        body: await readBody(response, maxBytes, cut),
      }
    } finally {
      response.destroy()
    }
  }
  throw new WebError("Too many redirects.")
}

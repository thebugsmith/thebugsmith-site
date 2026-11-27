---
title: All the things that goes behind hosting a static site.
date: 2026-11-27
category: Systems
cover: chain
subtitle: Hosting your own portfolio site for almost free.
excerpt: The registry record, the DNS authority, the edge, and the origin. What each one decides, and why the switches have to happen in this order.
tags: [DNS, Cloudflare, Oracle Cloud, Caddy, TLS]
---

A URL in the address bar is the last step of a chain that starts with a record in a registry. When something breaks, the useful question is which piece owns the name at that moment: the registrar, the DNS provider, the proxy in front, or the machine serving the files.

This is the order I set up `thebugsmith.site` in, what each step does, and the two places where doing them out of order makes the site look broken for some people and fine for others.

## The four pieces

| Piece | Here it lives | What it actually decides |
| --- | --- | --- |
| The name | Namecheap | Who owns the name for a year, and which nameservers the registry trusts |
| The zone | Cloudflare, free plan | Every DNS answer, TLS at the edge, caching, bots |
| The origin | Oracle Cloud, Always Free ARM | Where the files and Caddy run |
| The certificate | Caddy, from Let's Encrypt | That the origin can prove it is the origin |

Only one of those can be authoritative for DNS at a time. Most of the confusion in a setup like this comes from editing the wrong panel, which usually means editing a zone that nobody is asking.

## The name, from a registrar

A domain is a record in the registry for the TLD, in this case `.site`. The registrar is the company allowed to write that record on your behalf. What you buy is a lease on the name and, more importantly for everything that follows, a delegation: the record says which nameservers answer for it.

Namecheap also gives you a free DNS zone, and it is fine. It only answers while its nameservers are the ones named in the registry record. The moment you change the delegation, that zone becomes a well formatted file nobody reads.

Two details that matter later:

- The delegation is what you are really changing when you "move your DNS".
- The registrar is the only party that can publish a DNSSEC record for you, because that record lives in the parent zone, not in yours.

## The server, from the free tier

Oracle's Always Free tier includes Ampere A1 instances: up to 4 OCPUs and 24 GB of memory across the whole tenancy, 200 GB of block storage, and 10 TB of outbound traffic a month. For a static site that is a large amount of headroom. The site itself is a few megabytes and one small process.

A few things worth knowing before you build anything on it:

- When you try to get a new instance, you might see "Out of host capacity" at launch time. Means no more instances can be created in that availability domain. This is common as the free tier is popular. Since oracle reclaims unused instances, you have to keep trying until one is available. I will soon share a guide on how to make this easier.
- An instance gets an ephemeral public address. A reserved public address stays yours if you terminate and rebuild the instance. That matters while you are still wiring things up, and matters less once a proxy is in front.

The public address is the one value DNS will point at, so find it before touching the zone. In the OCI console it is on the instance details page, and the VCN's routing is already set up by the default networking.

## Prepare the zone before you move the delegation

In Cloudflare, add the apex domain on the free plan. It scans for existing records and offers to import them, then shows you two nameservers of its own.

What the zone needs to contain is small:

- `A` for `@` pointing at the instance address.
- `A` for `www` pointing at the same address.

![Cloudflare's DNS table showing one A record for @ with the value your_server_ip, proxy status DNS only](cloudflare-a-record-apex.png "The apex record, grey cloud, pointing at the instance address")

![The same table for www, pointing at the same address, also DNS only](cloudflare-a-record-www.png "The www record, set up the same way")

Both start on a grey cloud, which is Cloudflare's way of saying "DNS only". The record is published, answers are signed later if you set that up, and no traffic goes through Cloudflare.

Deleting the records Namecheap created is not strictly required for the site to work, since they stop being authoritative. It is still worth doing, because the next six months of confusion come from having two panels that look like they control the same name.

> [!NOTE] Grey cloud first, deliberately
> With the proxy off, the name resolves directly to the instance. `dig` shows the address you expect, and Caddy can finish its first certificate without a second TLS layer in the path. If something is wrong at this point, there are two moving parts instead of four.

## DNSSEC has an order, and the first time it is "off"

DNSSEC is signatures on DNS answers. The chain works from the root down: the parent zone holds a record for the child, and that record names the key the child will sign with. For `thebugsmith.site`, the `.site` registry holds a DS record, and only your registrar can put it there.

That DS record points at the keys of whichever DNS provider was authoritative when you enabled it. If Namecheap has DNSSEC on and you switch the nameservers to Cloudflare, a validating resolver asks Cloudflare, gets an answer signed by a key that the parent zone has never heard of, and returns `SERVFAIL`. The site is down for anyone whose resolver validates, and up for anyone with a cached older answer, which is the worst kind of bug to diagnose.

So the order is: turn DNSSEC off at Namecheap, wait for the DS record to leave the parent zone, then change the nameservers.

> [!WARNING] Remove the DS before the delegation, not after
> If the site suddenly fails to resolve for some people and not others right after a DNS move, a leftover DS record is the first thing to check. It also has its own propagation delay, so treat it as a change you wait for, not a toggle you flip.

## Wait for the delegation

The change is done when a public resolver says so, not when the dashboard says saved. Two commands answer the only questions that matter:

```sh
dig +short NS thebugsmith.site @1.1.1.1
dig +short A thebugsmith.site @1.1.1.1
```

The first should list the two nameservers Cloudflare gave you. The second should print the instance address. Asking a public resolver directly (`@1.1.1.1`, `@8.8.8.8`) skips whatever your laptop has cached. Asking two different ones is a cheap way to catch a resolver that is still holding the old answer.

This wait is not ceremonial. Caddy is about to ask Let's Encrypt to validate the name, and Let's Encrypt validates by looking the name up and connecting to it. If the delegation has not reached the resolvers it uses, validation fails. Failures are rate limited (five per hostname per hour), so a few impatient retries can lock you out of the thing you were testing.

## Two firewalls, both have to agree

Oracle's default security list allows SSH and nothing else. That is the network-level filter, applied before the packet reaches the instance. The image also filters: Oracle Linux runs `firewalld`, and the Ubuntu images ship `iptables` rules that accept SSH and reject the rest, persisted across reboots.

Both have to allow the traffic. In the VCN, add ingress rules for TCP 80 and 443 from `0.0.0.0/0`, and `::/0` if you want IPv6. On the instance:

```sh
# Oracle Linux
sudo firewall-cmd --permanent --add-service=http --add-service=https
sudo firewall-cmd --reload

# Ubuntu image: position matters, the image ends with a REJECT rule
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save
```

Port 80 is not optional even though every visitor will end up on HTTPS. It carries the redirect from HTTP to HTTPS, and it is one of the two ways a certificate authority can validate the origin.

The failure modes are worth memorising because they look different. A connection that is refused means the packet arrived and nothing was listening. A connection that times out, with no reply at all, usually means something dropped it: the security list, the host firewall, or both.

## Caddy, and the certificate

Caddy is a web server that obtains and renews TLS certificates on its own, redirects HTTP to HTTPS by default, and serves files or proxies to another port. For a static site the whole configuration is a few lines.

The site is built locally into `dist/`, copied to the server, and served from there:

```sh
rsync -av --delete dist/ cookie@<server>:/var/www/thebugsmith.site/
```

The `Caddyfile` names both hostnames, so one certificate covers the apex and `www`:

```caddyfile
thebugsmith.site, www.thebugsmith.site {
	root * /var/www/thebugsmith.site
	file_server
	encode zstd gzip
}
```

`root` sets the document root, `file_server` serves the files and writes the index for directory URLs, `encode` compresses text responses. `caddy validate` reads the file without starting anything, and the service reload picks it up.

Then the part that was worth waiting for:

```sh
journalctl -u caddy -f | grep -i certificate
```

Caddy logs the issuance and the renewal schedule. Certificates live under `/var/lib/caddy/.local/share/caddy/certificates`. From outside the machine, two checks confirm it end to end:

```sh
curl -sSI https://thebugsmith.site | head -3
openssl s_client -connect thebugsmith.site:443 -servername thebugsmith.site </dev/null 2>/dev/null | openssl x509 -noout -issuer -dates
```

The first should show `HTTP/2 200` and a `server: Caddy` header. The second should show an issuer from Let's Encrypt and dates about ninety days apart, renewed automatically long before they matter.

A custom 404 needs one extra block, because `file_server` answers with its own empty one otherwise:

```caddyfile
handle_errors {
	@notfound expression {err.status_code} == 404
	rewrite @notfound /404.html
	file_server
}
```

## Flip the cloud to orange

Turning the proxy on changes what the name means. Cloudflare now answers DNS with its own anycast addresses, terminates TLS at the edge, opens a second connection to the origin, and applies caching, bot rules and analytics on the way through. The instance address stops being published, which is not secrecy, but it does remove the easiest way to find and hit the server directly.

The SSL/TLS mode is the setting that decides how that second connection is made:

| Mode | What it means |
| --- | --- |
| Flexible | Cloudflare talks HTTP to the origin. The padlock is about the edge only, and redirect loops get easy to create. Not used here. |
| Full | Cloudflare talks HTTPS to the origin but does not check the certificate. Self signed would pass. |
| Full (strict) | Cloudflare validates the origin certificate against a real CA. |

Full (strict) is the right choice here for a simple reason: Caddy already has a valid certificate from a public CA. Strict costs nothing extra and closes the gap where anything between the two can pretend to be the origin.

The rest of the dashboard settings, briefly:

| Setting | What it does |
| --- | --- |
| Always Use HTTPS | Answers plain HTTP requests with a redirect at the edge, before the origin sees them. |
| Automatic HTTPS Rewrites | Rewrites `http://` subresource URLs in HTML to `https://`, which matters on pages written years ago. |
| TLS 1.3 | Allows the modern handshake. HTTP/3 depends on it. |
| HTTP/3 | Serves over QUIC, which recovers faster on a lossy mobile connection. |
| Minimum TLS version | Refuses TLS 1.0 and 1.1, which no current browser uses. |
| HSTS | Tells browsers to stop trying plain HTTP for this domain, for a fixed period. It only goes one way, so it gets its own section below. |
| Smart Tiered Cache | Caches at a nearby upper-tier data centre, so a cache miss reaches the origin once instead of once per data centre. |
| Bot Fight Mode | Challenges traffic that looks automated. It will also challenge `curl` and some uptime checkers, and on the free plan it cannot be excluded for specific requests. |

Two things change for debugging once the proxy is on. `dig` no longer tells you anything about the origin, because it returns Cloudflare's addresses. And a deploy that does not appear is usually cache, not deployment: Cloudflare caches assets by file extension by default, and does not cache HTML unless you add a rule for it.

When the origin itself is the problem, the edge error code is the diagnostic: 521 means the origin refused the connection, 522 means it timed out, 525 means the TLS handshake failed, 526 means the certificate at the origin was not valid. Each one points at a different line in the Caddy log.

## TLS at the edge, in three settings

Full (strict) decides how Cloudflare talks to Caddy. The other half is how a visitor reaches Cloudflare, and there three settings matter.

**Minimum TLS version** is the floor. TLS 1.0 and 1.1 were deprecated in 2021 and no current browser will negotiate them, so leaving them enabled only gives old scanners and bots something to connect to. A floor of 1.2 keeps every normal client working. A 1.3-only floor is defensible and slightly stricter, but it drops older Android builds and anything still on Windows 7, so it is a decision about your readers rather than a free improvement.

**TLS 1.3** should be on. It is one round trip instead of two, only modern ciphers are on offer, and forward secrecy is not optional in it. There is no reason to switch it off.

**HTTP/3** should be on as well. It is QUIC, which is TLS 1.3 carried over UDP, so the toggle depends on TLS 1.3 being enabled. The practical difference is recovery on a bad mobile connection, where a lost packet costs less than it does over TCP. Browsers discover it from a response header, so a client that does not support it simply stays on HTTP/2.

Two certificate conversations run in parallel: Cloudflare presents its own certificate to the browser, and validates Caddy's certificate when it fetches the page. Caddy renews from Let's Encrypt about thirty days before expiry, so neither end needs attention. If a renewal ever fails, the edge answers 526 and the reason is in the Caddy log, not in the dashboard.

## HSTS is a promise the browser keeps

HSTS is a single response header, and it is the only setting here that a browser enforces on its own, later, without asking anyone.

```
Strict-Transport-Security: max-age=31536000; includeSubDomains
```

It means: for the next year, never open this host over plain HTTP, and do not let the reader click through a certificate warning to get here anyway. Always Use HTTPS already redirects a plain HTTP request, but the redirect happens after that insecure request has gone out, so it is the weak moment. HSTS closes the gap from the first response onward.

In Cloudflare it lives under SSL/TLS, Edge Certificates, HSTS, and it asks for three things.

| Field | What it commits you to |
| --- | --- |
| Max Age | How long each browser remembers, in seconds. Six months is `15552000`; a year is the usual end state. |
| Include subdomains | Every subdomain, existing or created later, must serve valid HTTPS. One forgotten development record breaks the whole domain for that browser. |
| Preload | Asks browser vendors to add the domain to a list compiled into the browser. Adding it is a form; removing it takes months and a second form. |

> [!WARNING] HSTS is quick to enable and slow to undo
> Once a browser has the header, it refuses plain HTTP for that host until the max age expires, and a certificate error cannot be clicked through. If HTTPS breaks after that point, returning readers cannot reach the site at all. Leave preload off until the domain has been HTTPS-only for a year, every subdomain has a certificate, and nothing on any page loads over `http://`.

Two checks before turning it on: the certificate has to renew without help, which Caddy handles, and nothing on the page may load over plain HTTP. The console and the network panel will both say so if something does.

After enabling it, the header is easy to confirm:

```sh
curl -sI https://thebugsmith.site | grep -i strict-transport-security
```

One detail that surprises people: HSTS applies to browsers, not to the certificate authority. Renewal still uses a plain HTTP challenge on port 80, or a redirect to HTTPS that the authority follows, so certificates keep renewing while every browser is already refusing HTTP.

## DNSSEC, now that Cloudflare signs the zone

With the proxying settled, DNSSEC can go back on, this time on the zone that actually answers. Cloudflare signs the zone and shows the four values that go into the parent record:

- Key tag: which key signs the zone.
- Algorithm 13: ECDSA on P-256.
- Digest type 2: SHA-256.
- The digest itself: a hash of the public key.

Those go into Namecheap under Advanced DNS, DNSSEC. The registrar passes them to the `.site` registry, which is the only place the record counts. Cloudflare reports the zone as active once the DS record appears in the parent zone, and the dashboard gives it up to a day for that to happen.

Two checks afterwards, one per half of the chain:

```sh
dig +dnssec thebugsmith.site @1.1.1.1 | grep -E 'RRSIG|flags'
dig +short DS thebugsmith.site @1.1.1.1
```

The first shows signature records and, when the resolver validated them, the `ad` flag in the header. The second shows the digest you pasted, coming back from the registry. A validator such as DNSViz is the last word if anything looks off.

The rule to remember is that DNSSEC is a chain with two ends, and the registrar holds one of them. Any future move of the zone starts with removing the DS record, and ends with adding the new one.

## What this costs, and what to watch

The domain is the only recurring bill, roughly ten to fifteen dollars a year depending on the TLD. The instance, the certificate, the DNS and the proxy are all free tiers. For a portfolio that is a fair trade.

What it costs instead is attention in three places: the free instance's capacity when you want to rebuild it, port 80 staying reachable so Caddy can renew, and the DS record if the DNS provider ever changes.

The proxy hides the origin address, but the machine still exists. Anything that leaks the address, a screenshot of a terminal, an SSH command in a public repository, undoes that one benefit, and it is the easiest thing in the setup to give away.

The four pieces are not difficult on their own. The work is knowing which one is authoritative at the moment you are editing it, and doing the two switches that have an order (the delegation first, then DNSSEC) in that order.

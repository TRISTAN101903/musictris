# MUNICTRIS source handoff status

**Founder:** NM TRISTAN  
**Slogan:** Every Sound Has a Name.

This archive contains the current working source tree. It is an implemented web application, but the checks below do not establish that every requested production feature or device/browser has been completed.

## Checked for this handoff

- Backend integration suite: 5 tests passed, 0 failed. Coverage includes catalog/search, license rules, valid-play chart counting, auth/library, upload/stream range, and identify flows.
- Frontend TypeScript and Vite production build passed (`npm test` runs these after the backend tests).
- Runtime used for those checks: Node.js 24.22.3.
- Internet Archive seed references: all 20 metadata records were reachable; each declared license URL matched the record metadata and all referenced audio filenames were present at check time.
- The ZIP excludes `.env` files, dependency folders, build output, runtime databases, logs, and Python caches. It includes `.env.example` and the project lockfiles.

## Source availability

| Provider | Current state | Requirements / limits |
| --- | --- | --- |
| Internet Archive | Adapter enabled; public catalog search and stream resolution are implemented. | No API key. Availability, item metadata and rights can change; verify records before production use. |
| Artist/Admin upload | Local upload adapter and rights declaration flow are implemented. | Files are stored on the server's local disk. Operators must review rights reports and maintain evidence of permissions. |
| Jamendo | Adapter implementation is present but not configured in this package. | Requires a Jamendo client ID; live API and playback were not tested without credentials. |
| Spotify | Not integrated. | No Spotify API or scraping is used. |

The included starter catalog is 20 curated Internet Archive references, not a large commercial music catalog and not a Vietnam-only chart. Chart counts come from valid play events recorded by this app; there are no fabricated play totals.

## Known incomplete production work

- Identify fingerprints and matches tracks indexed in the MUNICTRIS catalog. It does not yet query AcoustID or AUDD; those environment variables are placeholders only. It cannot promise a match for music absent from the catalog.
- Offline downloads use browser Cache API and IndexedDB. A paused download can be retried, but it currently starts from the beginning rather than resuming with an HTTP Range request.
- PostgreSQL schema and adapter exist, but PostgreSQL requires separately installing `pg` and configuring a database. SQLite is the tested default.
- Redis and S3/R2 settings are placeholders; Redis caching and object-storage adapters are not implemented.
- UI behavior has not been manually exercised on Android Browser, iPhone Safari, desktop Edge/Chrome, or physical tablet/phone devices in this handoff.
- Production operations still need deployment secrets, HTTPS, backups, monitoring, storage/CDN planning, rate limiting review, and a real rights review process.

## Recheck commands

From the project root, with Node.js 22.13 or later:

```bash
npm run install:all
npm test
npm run build
```

`npm test` runs the backend integration tests and the frontend production build. `npm run build` builds both services for deployment.

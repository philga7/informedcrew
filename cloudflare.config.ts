// The two Cloudflare Workers. Both serve the built files and run no script. Deploys pass the
// mode, and `cf deploy` connects the address to the Worker, replacing any A, AAAA or CNAME
// record that address had. See docs/RUNBOOK.md.
import { defineConfig } from 'cf/config';

const WORKERS = {
  qa: { name: 'informedcrew-qa', domain: 'qa.informedcrew.com' },
  production: { name: 'informedcrew', domain: 'informedcrew.com' },
};

export default defineConfig(({ mode }) => {
  const worker = Object.hasOwn(WORKERS, mode ?? '') && WORKERS[mode as keyof typeof WORKERS];
  if (!worker) throw new Error(`Deploy with --mode qa or --mode production, not ${mode}`);
  return {
    worker: {
      name: worker.name,
      compatibilityDate: '2026-12-31',
      domains: [worker.domain],
      workersDev: false,
      previewUrls: false,
      assets: { notFoundHandling: 'none' },
    },
  };
});

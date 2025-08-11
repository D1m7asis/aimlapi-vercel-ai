import 'dotenv/config';
import { aimlapi } from 'src/aimlapi-provider';
import fs from 'node:fs/promises';

async function main() {
  const model = aimlapi.imageModel('flux-pro');

  const res = await model.doGenerate({
    prompt: 'a red balloon floating over snowy mountains, cinematic',
    n: 1,
    aspectRatio: '16:9',
    seed: 42,
    size: '1024x768',
    providerOptions: {},
  });

  await fs.writeFile('out.png', Buffer.from(res.images[0], 'base64'));
  console.log('✅ Saved image to out.png');
}

main().catch(console.error);

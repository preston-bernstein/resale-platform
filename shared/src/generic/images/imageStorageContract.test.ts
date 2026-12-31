import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  type S3Client,
} from '@aws-sdk/client-s3';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  type ImageStoragePort,
  InMemoryImageStorage,
  LocalFilesystemImageStorage,
  S3ImageStorage,
} from './imageStorage.js';

/** Stands in for an S3 bucket: answers the three commands the adapter sends. */
function stubS3Client(): S3Client {
  const objects = new Map<string, Uint8Array>();
  const send = (command: unknown) => {
    if (command instanceof PutObjectCommand) {
      objects.set(command.input.Key!, command.input.Body as Uint8Array);
      return Promise.resolve({});
    }
    if (command instanceof GetObjectCommand) {
      const stored = objects.get(command.input.Key!);
      if (!stored)
        return Promise.reject(Object.assign(new Error('missing'), { name: 'NoSuchKey' }));
      return Promise.resolve({ Body: { transformToByteArray: () => Promise.resolve(stored) } });
    }
    if (command instanceof DeleteObjectCommand) {
      objects.delete(command.input.Key!);
      return Promise.resolve({});
    }
    return Promise.reject(new Error('unexpected S3 command'));
  };
  return { send } as unknown as S3Client;
}

let tmpRoot: string;
let jpegWithExif: Buffer;

beforeAll(async () => {
  tmpRoot = await mkdtemp(path.join(os.tmpdir(), 'img-contract-'));
  jpegWithExif = await sharp({
    create: { width: 8, height: 8, channels: 3, background: { r: 10, g: 20, b: 30 } },
  })
    .withMetadata({ exif: { IFD0: { Make: 'SecretCamera' } } })
    .jpeg()
    .toBuffer();
});

afterAll(async () => {
  await rm(tmpRoot, { recursive: true, force: true });
});

const implementations: [string, () => ImageStoragePort][] = [
  ['InMemoryImageStorage', () => new InMemoryImageStorage()],
  ['LocalFilesystemImageStorage', () => new LocalFilesystemImageStorage(tmpRoot)],
  ['S3ImageStorage', () => new S3ImageStorage({ bucket: 'photos', client: stubS3Client() })],
];

describe.each(implementations)('ImageStoragePort contract: %s', (_name, create) => {
  it('stores an image without its EXIF data and reports the stored size', async () => {
    const store = create();
    const { sizeBytes } = await store.put('t1/i1/a.jpg', jpegWithExif, 'image/jpeg');
    const stored = await store.get('t1/i1/a.jpg');
    expect(stored?.length).toBe(sizeBytes);
    expect((await sharp(stored!).metadata()).exif).toBeUndefined();
  });

  it('returns null for a missing or deleted key and tolerates a repeat delete', async () => {
    const store = create();
    expect(await store.get('t1/i1/none.jpg')).toBeNull();
    await store.put('t1/i1/b.jpg', jpegWithExif, 'image/jpeg');
    await store.delete('t1/i1/b.jpg');
    expect(await store.get('t1/i1/b.jpg')).toBeNull();
    await expect(store.delete('t1/i1/b.jpg')).resolves.toBeUndefined();
  });

  it('rejects a key that escapes the store', async () => {
    const store = create();
    await expect(store.put('../x.jpg', jpegWithExif, 'image/jpeg')).rejects.toThrow(/Unsafe/);
    await expect(store.get('../x.jpg')).rejects.toThrow(/Unsafe/);
    await expect(store.delete('../x.jpg')).rejects.toThrow(/Unsafe/);
  });
});

import { Alert } from '@/shared/ui/alert';

/** Says why server data is missing, so a failed or invalid reply never looks like an empty list. */
export function LoadError({ error }: { error: Error | null }) {
  if (!error) return null;
  return <Alert variant="danger">{error.message}</Alert>;
}

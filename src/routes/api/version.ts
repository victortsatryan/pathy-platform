import { createFileRoute } from '@tanstack/react-router';
import { deployedVersionResponse } from '@/lib/deployed-version.server';

export const Route = createFileRoute('/api/version')({
  server: { handlers: { GET: () => deployedVersionResponse() } },
});

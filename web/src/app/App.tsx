import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './AppShell';
import { ActionQueuePage } from '@/app/pages/ActionQueuePage';
import { CapturePage } from '@/app/pages/CapturePage';
import { ChannelsPage } from '@/app/pages/ChannelsPage';
import { IntakePage } from '@/app/pages/IntakePage';
import { OffersPage } from '@/app/pages/OffersPage';
import { TasksAndHoldsPage } from '@/app/pages/TasksAndHoldsPage';

/** @public */
export function AppRoutes() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<ActionQueuePage />} />
        <Route path="/capture" element={<CapturePage />} />
        <Route path="/intake" element={<IntakePage />} />
        <Route path="/items" element={<IntakePage />} />
        <Route path="/items/:id" element={<IntakePage />} />
        <Route path="/offers" element={<OffersPage />} />
        <Route path="/offers/:threadId" element={<OffersPage />} />
        <Route path="/tasks" element={<TasksAndHoldsPage />} />
        <Route path="/tasks/:taskId" element={<TasksAndHoldsPage />} />
        <Route path="/reservations/:id" element={<TasksAndHoldsPage />} />
        <Route path="/conflicts/:id" element={<TasksAndHoldsPage />} />
        <Route path="/channels" element={<ChannelsPage />} />
        <Route path="/channels/:channel" element={<ChannelsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 10_000 } },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </QueryClientProvider>
  );
}

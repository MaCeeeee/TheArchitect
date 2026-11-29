// @vitest-environment jsdom
/**
 * THE-857 — "Download my data" calls the export endpoint and saves the file.
 */
import '@testing-library/jest-dom/vitest';
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const exportMyData = vi.fn();
vi.mock('../../services/api', () => ({ settingsAPI: { exportMyData: () => exportMyData() } }));
const saveBlob = vi.fn();
vi.mock('../../utils/download', async () => ({
  ...(await vi.importActual<typeof import('../../utils/download')>('../../utils/download')),
  saveBlob: (...a: unknown[]) => saveBlob(...a),
}));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));

const { default: AccountSection } = await import('./AccountSection');

beforeEach(() => {
  exportMyData.mockReset();
  saveBlob.mockReset();
});

describe('AccountSection — Your Data', () => {
  test('downloads the export under the server-provided filename', async () => {
    const blob = new Blob(['{}'], { type: 'application/json' });
    exportMyData.mockResolvedValue({ data: blob, headers: { 'content-disposition': 'attachment; filename="x.json"' } });
    render(<AccountSection />);
    fireEvent.click(screen.getByRole('button', { name: 'Download my data' }));
    await waitFor(() => expect(saveBlob).toHaveBeenCalledWith(blob, 'x.json'));
    expect(screen.getByRole('button', { name: 'Download my data' })).toBeEnabled();
  });

  test('a failed export saves nothing and re-enables the button', async () => {
    exportMyData.mockRejectedValue(new Error('429'));
    render(<AccountSection />);
    fireEvent.click(screen.getByRole('button', { name: 'Download my data' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Download my data' })).toBeEnabled());
    expect(saveBlob).not.toHaveBeenCalled();
  });
});

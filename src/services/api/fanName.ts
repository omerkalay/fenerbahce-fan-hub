import type { User } from 'firebase/auth';
import { BACKEND_URL } from './base';

/** The name the tables show for a signed-in fan, such as "Taraftar 4821" when the account has none. */
export const fetchFanName = async (user: User): Promise<string> => {
    const response = await fetch(`${BACKEND_URL}/fan-name`, {
        headers: { Authorization: `Bearer ${await user.getIdToken()}` }
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.name) throw new Error(payload?.error || 'İsim alınamadı.');
    return String(payload.name);
};

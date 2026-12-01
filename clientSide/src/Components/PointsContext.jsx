import API_URL from '../config/api.js';
import apiFetch from '../config/apiFetch.js';
import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useAuth } from './Login/AuthContext';

const PointsContext = createContext();

export const usePoints = () => useContext(PointsContext);

/**
 * Points are owned by the server. The client can:
 *  - read the total (fetchPoints)
 *  - ask the server to check a finished game question and give its reward (claimQuestionReward)
 *  - show a total the server already returned, e.g. after an exam answer (setTotalFromServer)
 * It can never set the total itself.
 */
export const PointsProvider = ({ children }) => {
  const { userData } = useAuth();
  const userId = userData?.id;
  const [points, setPoints] = useState(0);

  const fetchPoints = useCallback(async () => {
    if (!userId) return;
    try {
      const response = await apiFetch(`${API_URL}/api/user/getStudentPoints/${userId}`);
      if (!response.ok) return;
      const data = await response.json();
      setPoints(data.points ?? 0);
    } catch (error) {
      console.error('Error fetching points:', error);
    }
  }, [userId]);

  const setTotalFromServer = useCallback((total) => {
    if (typeof total === 'number') setPoints(total);
  }, []);

  /**
   * @param {{ question_id: number, answer_ids?: number[], code?: string }} payload
   * @returns {Promise<{ awarded: number, total: number } | null>}
   */
  const claimQuestionReward = useCallback(async (payload) => {
    if (!userId || !payload?.question_id) return null;
    try {
      const response = await apiFetch(`${API_URL}/api/progress/completeQuestion`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        console.error('Reward not given:', data.error || response.status);
        return null;
      }
      setTotalFromServer(data.total);
      return data;
    } catch (error) {
      console.error('Error claiming reward:', error);
      fetchPoints();
      return null;
    }
  }, [userId, fetchPoints, setTotalFromServer]);

  useEffect(() => {
    if (userId) fetchPoints();
  }, [userId, fetchPoints]);

  return (
    <PointsContext.Provider value={{ points, fetchPoints, claimQuestionReward, setTotalFromServer }}>
      {children}
    </PointsContext.Provider>
  );
};

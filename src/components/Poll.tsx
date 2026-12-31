import { useState, useEffect, useRef } from 'react';
import { ref, onValue, get } from 'firebase/database';
import { BarChart3, CheckCircle } from 'lucide-react';
import { database } from '../firebase';
import { useAuth } from '../contexts/authContextDef';
import { getSignInErrorMessage } from '../utils/authHelpers';
import GoogleSignInModal, { GoogleSignInButton } from './GoogleSignInModal';
import PollOption from './PollOption';
import { submitPollVote } from '../services/api';
import { showSiteNotice } from '../utils/siteNotice';
import { errorText } from '../utils/errorText';

interface PollProps {
  opponentName?: string;
  matchId: number | string;
  /** Kickoff in seconds; the poll takes no votes after it. */
  startTimestamp?: number;
  previewOnly?: boolean;
}

type VoteOption = 'home' | 'away' | 'draw';

interface Votes {
  home: number;
  away: number;
  draw: number;
}

// Longest delay a browser timer can take.
const MAX_TIMER_MS = 2_147_483_647;

const useKickoffPassed = (startTimestamp?: number): boolean => {
  const kickoffMs = Number(startTimestamp) * 1000 || 0;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const remaining = kickoffMs - Date.now();
    if (!kickoffMs || remaining <= 0) {
      setNow(Date.now());
      return;
    }
    const timer = setTimeout(() => setNow(Date.now()), Math.min(remaining, MAX_TIMER_MS));
    return () => clearTimeout(timer);
  }, [kickoffMs]);

  return kickoffMs > 0 && now >= kickoffMs;
};

const Poll = ({ opponentName = 'Rakip Takım', matchId, startTimestamp, previewOnly = false }: PollProps) => {
  const { user, loading: authLoading, signInWithGoogle } = useAuth();
  const [votes, setVotes] = useState<Votes>({ home: 0, away: 0, draw: 0 });
  const [hasVoted, setHasVoted] = useState(false);
  const [showSignIn, setShowSignIn] = useState(false);
  const [userVote, setUserVote] = useState<VoteOption | null>(null);
  const [loading, setLoading] = useState(!previewOnly);
  const [error, setError] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signInSuccess, setSignInSuccess] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const isClosed = useKickoffPassed(startTimestamp);
  const voteBlockedUntil = useRef(0);

  const match = {
    home: 'Fenerbahçe',
    away: opponentName
  };

  useEffect(() => {
    if (previewOnly) {
      setVotes({ home: 0, away: 0, draw: 0 });
      setHasVoted(false);
      setUserVote(null);
      setError(null);
      setLoading(false);
      return;
    }

    if (!matchId) {
      setLoading(false);
      return;
    }

    const votesRef = ref(database, `match_polls/${matchId}/votes`);
    const unsubscribeVotes = onValue(
      votesRef,
      (snapshot) => {
        const data = snapshot.val();
        if (data) {
          setVotes({
            home: data.home || 0,
            away: data.away || 0,
            draw: data.draw || 0
          });
        } else {
          setVotes({ home: 0, away: 0, draw: 0 });
        }
        setLoading(false);
      },
      () => {
        setError('Anket verileri yüklenemedi.');
        setLoading(false);
      }
    );

    if (user) {
      const userVoteRef = ref(database, `match_polls/${matchId}/users/${user.uid}`);
      get(userVoteRef)
        .then((snapshot) => {
          if (snapshot.exists()) {
            setHasVoted(true);
            setUserVote(snapshot.val() as VoteOption);
          } else {
            setHasVoted(false);
            setUserVote(null);
          }
        })
        .catch((voteError) => {
          console.error('Error checking user vote:', voteError);
        });
    } else {
      setHasVoted(false);
      setUserVote(null);
    }

    return () => {
      unsubscribeVotes();
    };
  }, [matchId, previewOnly, user]);

  const closeSignInModal = () => {
    setShowSignIn(false);
    setAuthError(null);
    setSignInSuccess(false);
  };

  const handleVote = async (option: VoteOption) => {
    if (previewOnly) return;
    if (hasVoted || isClosed || !matchId) return;
    if (Date.now() < voteBlockedUntil.current) return;

    if (!user) {
      setAuthError(null);
      setShowSignIn(true);
      return;
    }

    try {
      const idToken = await user.getIdToken();
      const result = await submitPollVote(matchId, option, idToken);

      setVotes({
        home: result.votes.home,
        away: result.votes.away,
        draw: result.votes.draw
      });
      setHasVoted(true);
      setUserVote(result.userVote);
    } catch (voteError) {
      console.error('Vote failed:', voteError);
      showSiteNotice(errorText(voteError, 'Oy verilemedi. Tekrar dene.'));
    }
  };

  const showResults = hasVoted || isClosed;
  const totalVotes = (votes.home || 0) + (votes.away || 0) + (votes.draw || 0);

  const getPercentage = (count: number): number => {
    if (!totalVotes) return 0;
    return Math.round(((count || 0) / totalVotes) * 100);
  };

  if (loading || (!previewOnly && authLoading) || error || !matchId) return null;

  return (
    <>
      {!previewOnly && <GoogleSignInModal
        open={showSignIn}
        title="Oy Kullan"
        heading="Oy vermek için giriş yap"
        description="Google hesabınla giriş yap ve maç tahminini paylaş."
        icon={<BarChart3 className="w-8 h-8 text-yellow-400" />}
        authError={authError}
        onClose={closeSignInModal}
        footer={
          !signInSuccess ? (
            <p className="text-xs text-slate-400 mt-4">Giriş yaptıktan sonra oyunu kullanabilirsin.</p>
          ) : undefined
        }
      >
        {signInSuccess ? (
          <div className="flex flex-col items-center gap-2 py-2">
            <CheckCircle className="w-10 h-10 text-green-400" />
            <p className="text-green-400 font-semibold">Giriş başarılı!</p>
            <p className="text-xs text-slate-400">Şimdi oyunu kullanabilirsin.</p>
          </div>
        ) : (
          <GoogleSignInButton
            onClick={async () => {
              try {
                const outcome = await signInWithGoogle();
                if (outcome !== 'cancelled') {
                  setAuthError(null);
                  setSignInSuccess(true);
                  voteBlockedUntil.current = Date.now() + 1000;
                  setTimeout(() => {
                    setShowSignIn(false);
                    setSignInSuccess(false);
                  }, 1200);
                }
              } catch (signInError) {
                setAuthError(getSignInErrorMessage(signInError));
                console.error('Google sign-in failed:', signInError);
              }
            }}
          />
        )}
      </GoogleSignInModal>}

      <div className="page-section">
        <button
          type="button"
          onClick={() => setIsExpanded(!isExpanded)}
          className="w-full flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-full bg-white/10 text-yellow-400">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="text-left">
              <h3 className="text-base font-bold text-white">Maçı Kim Kazanır?</h3>
              <p className="text-xs text-slate-400">
                {isClosed ? 'Maç başladı, anket kapandı' : hasVoted ? 'Oyunu kullandın' : !user ? 'Oy vermek için giriş yap' : 'Tahminini yap'}
                <span className="text-slate-400"> · Toplam: {totalVotes} oy</span>
              </p>
            </div>
          </div>
          <div className={`transform transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`}>
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-slate-400" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
            </svg>
          </div>
        </button>

        <div className={`transition-all duration-500 ease-in-out ${isExpanded ? 'max-h-[500px] opacity-100' : 'max-h-0 overflow-hidden opacity-0'}`}>
          <div className="pt-2">
            <PollOption
              label={match.home}
              percentage={getPercentage(votes.home)}
              onClick={() => handleVote('home')}
              disabled={showResults}
              isWinner={showResults && votes.home >= votes.away && votes.home >= votes.draw}
              isUserChoice={userVote === 'home'}
            />
            <PollOption
              label="Beraberlik"
              percentage={getPercentage(votes.draw)}
              onClick={() => handleVote('draw')}
              disabled={showResults}
              isWinner={showResults && votes.draw >= votes.home && votes.draw >= votes.away}
              isUserChoice={userVote === 'draw'}
            />
            <PollOption
              label={match.away}
              percentage={getPercentage(votes.away)}
              onClick={() => handleVote('away')}
              disabled={showResults}
              isWinner={showResults && votes.away >= votes.home && votes.away >= votes.draw}
              isUserChoice={userVote === 'away'}
            />
          </div>
        </div>
      </div>
    </>
  );
};

export default Poll;

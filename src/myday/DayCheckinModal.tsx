import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { AvatarStack } from '../components/Avatar';
import { GlyphIcon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { OptionGroup } from '../components/OptionGroup';
import { addDays, dayKey, fmtTime } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { playSound, withSoundMuted } from '../lib/sounds';
import { addQuickMyDayTask, recordDayCheckin, snoozeDayItem, type DayCheckinMode } from '../lib/myday';
import type { DaySourceId, DayTaskItem } from '../modules/dayProviders';
import type { CalEvent, Member } from '../types';
import { DayRing } from './DayRing';
import { t } from '../i18n';

interface CheckinSummary {
  completed: number;
  moved: number;
  snoozed: number;
  shifted: number;
  added: number;
  kept: number;
}

export function DayCheckinModal({
  onReviewPet,
  initialMode,
  today,
  scopeKey,
  personName,
  ringColor,
  openItems,
  doneItems,
  tomorrowTaskCount,
  tomorrowFirstEvent,
  todayFirstEvent,
  weatherText,
  mealText,
  birthdayText,
  actorMemberId,
  defaultNewMemberIds,
  memberById,
  onClose,
}: {
  onReviewPet: (id: string) => void;
  initialMode: DayCheckinMode;
  today: Date;
  scopeKey: string;
  personName?: string;
  ringColor: string;
  openItems: DayTaskItem[];
  doneItems: DayTaskItem[];
  tomorrowTaskCount: number;
  tomorrowFirstEvent?: CalEvent;
  todayFirstEvent?: CalEvent;
  weatherText?: string;
  mealText?: string;
  birthdayText?: string;
  actorMemberId?: string;
  defaultNewMemberIds: string[];
  memberById: ReadonlyMap<string, Member>;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<DayCheckinMode>(initialMode);
  const [phase, setPhase] = useState<'intro' | 'cards' | 'summary'>(() =>
    initialMode === 'morning' ? 'intro' : openItems.length > 0 ? 'cards' : 'summary',
  );
  // Capture a stable queue snapshot for the card stack so completing items cleanly advances through cards
  const [queueIds, setQueueIds] = useState<string[]>(() => openItems.map((x) => x.id));
  const [index, setIndex] = useState(0);
  const [quickText, setQuickText] = useState('');
  const [dragX, setDragX] = useState(0);
  const [exitDir, setExitDir] = useState<'left' | 'right' | null>(null);
  const [summary, setSummary] = useState<CheckinSummary>({
    completed: 0,
    moved: 0,
    snoozed: 0,
    shifted: 0,
    added: 0,
    kept: 0,
  });

  const dragStart = useRef<{ x: number; pointerId: number } | null>(null);
  const rafId = useRef<number | null>(null);
  const exitTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (rafId.current != null) cancelAnimationFrame(rafId.current);
      if (exitTimer.current != null) window.clearTimeout(exitTimer.current);
    },
    [],
  );

  const todayYmd = dayKey(today);
  const tomorrowYmd = dayKey(addDays(today, 1));

  const itemMap = useMemo(() => new Map(openItems.map((item) => [item.id, item])), [openItems]);
  const remainingQueue = useMemo(() => {
    const out: DayTaskItem[] = [];
    for (let i = index; i < queueIds.length; i++) {
      const item = itemMap.get(queueIds[i]);
      if (item && !item.done) out.push(item);
    }
    return out;
  }, [queueIds, index, itemMap]);

  const currentCard = remainingQueue[0];
  const processedCount = Math.max(0, queueIds.length - remainingQueue.length);

  const switchMode = (next: DayCheckinMode) => {
    haptic('tap');
    if (exitTimer.current != null) {
      window.clearTimeout(exitTimer.current);
      exitTimer.current = null;
    }
    setExitDir(null);
    setMode(next);
    setQueueIds(openItems.map((x) => x.id));
    setIndex(0);
    setDragX(0);
    if (next === 'morning') setPhase('intro');
    else setPhase(openItems.length > 0 ? 'cards' : 'summary');
  };

  const advance = () => {
    setDragX(0);
    setExitDir(null);
    // Advance past current card
    const curId = currentCard?.id;
    const pos = curId ? queueIds.indexOf(curId, index) : -1;
    const nextIdx = pos >= 0 ? pos + 1 : index + 1;
    setIndex(nextIdx);
    const hasMore = queueIds.slice(nextIdx).some((id) => {
      const it = itemMap.get(id);
      return Boolean(it && !it.done);
    });
    if (!hasMore) {
      setPhase('summary');
    }
  };

  const animateExit = (dir: 'left' | 'right', work: () => void) => {
    if (exitDir) return;
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      work();
      advance();
      return;
    }
    setExitDir(dir);
    exitTimer.current = window.setTimeout(() => {
      exitTimer.current = null;
      work();
      advance();
    }, 360);
  };

  const handleCompleteCard = (item: DayTaskItem) => {
    if (item.reviewPetTaskId) {
      onReviewPet(item.reviewPetTaskId);
      return;
    }
    if (exitDir) return;
    haptic('match');
    playSound('todoDone');
    animateExit('right', () => {
      const undo = withSoundMuted(() => item.complete(actorMemberId));
      if (undo !== false) {
        setSummary((s) => ({ ...s, completed: s.completed + 1 }));
      }
    });
  };

  const handleDeferCard = (item: DayTaskItem) => {
    if (exitDir) return;
    haptic('tap');
    playSound('shopPop');
    animateExit('left', () => {
      if (item.canMoveDate && item.moveToDate) {
        item.moveToDate(tomorrowYmd);
        setSummary((s) => ({ ...s, moved: s.moved + 1 }));
      } else {
        snoozeDayItem(scopeKey, item.id, today);
        setSummary((s) => ({ ...s, snoozed: s.snoozed + 1 }));
      }
    });
  };

  const handleShiftLater = (item: DayTaskItem) => {
    if (!item.canShiftBucket || !item.shiftBucket) return;
    haptic('tap');
    const nextBucket = item.bucket === 'morning' ? 'day' : 'evening';
    item.shiftBucket(nextBucket);
    setSummary((s) => ({ ...s, shifted: s.shifted + 1 }));
    advance();
  };

  const handleKeepCard = () => {
    haptic('tap');
    setSummary((s) => ({ ...s, kept: s.kept + 1 }));
    advance();
  };

  const handleQuickAdd = () => {
    const clean = quickText.trim();
    if (!clean) return;
    haptic('tap');
    const added = addQuickMyDayTask(clean, {
      memberIds: defaultNewMemberIds,
      due: todayYmd,
      bucket: mode === 'morning' ? 'anytime' : 'evening',
    });
    if (added) {
      playSound('eventSaved');
      setQuickText('');
      setSummary((s) => ({ ...s, added: s.added + 1 }));
    }
  };

  const handleFinish = () => {
    if (mode === 'morning') {
      recordDayCheckin(scopeKey, 'morning', today);
      playSound('voiceOk');
      haptic('match');
    } else if (mode === 'evening') {
      recordDayCheckin(scopeKey, 'evening', today);
      playSound('voiceOk');
      haptic('combo');
    } else {
      haptic('tap');
    }
    onClose();
  };

  // Swipe gestures on the active card (rAF-throttled, with full button alternatives)
  const onCardPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    dragStart.current = { x: e.clientX, pointerId: e.pointerId };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const onCardPointerMove = (e: RPointerEvent<HTMLDivElement>) => {
    const st = dragStart.current;
    if (!st || st.pointerId !== e.pointerId) return;
    const dx = Math.max(-140, Math.min(140, e.clientX - st.x));
    if (rafId.current != null) cancelAnimationFrame(rafId.current);
    rafId.current = requestAnimationFrame(() => setDragX(dx));
  };

  const onCardPointerUp = (e: RPointerEvent<HTMLDivElement>) => {
    const st = dragStart.current;
    if (!st || st.pointerId !== e.pointerId) return;
    dragStart.current = null;
    if (rafId.current != null) {
      cancelAnimationFrame(rafId.current);
      rafId.current = null;
    }
    const dx = e.clientX - st.x;
    if (currentCard && dx > 85) {
      handleCompleteCard(currentCard);
    } else if (currentCard && dx < -85) {
      handleDeferCard(currentCard);
    } else {
      setDragX(0);
    }
  };

  // Group today's done items by source for the evening wrap-up summary
  const doneBreakdown = useMemo(() => {
    const counts = new Map<DaySourceId, number>();
    for (const item of doneItems) {
      counts.set(item.source, (counts.get(item.source) ?? 0) + 1);
    }
    return [...counts.entries()];
  }, [doneItems]);

  const totalToday = doneItems.length + openItems.length;
  const membersOf = (ids: readonly string[]) => ids.map((id) => memberById.get(id)).filter((m): m is Member => Boolean(m));
  const canShiftNow = Boolean(
    mode === 'midday' &&
    currentCard?.canShiftBucket &&
    currentCard.shiftBucket &&
    (currentCard.bucket === 'morning' || currentCard.bucket === 'day'),
  );

  return (
    <Modal onClose={onClose} label={t(`myday.checkin.titles.${mode}`)}>
      <div className="modal myday-checkin">
        <div className="myday-modal-head myday-checkin-head">
          <div className="myday-checkin-title-row">
            <h2>{t(`myday.checkin.titles.${mode}`)}</h2>
            <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
              <GlyphIcon glyph="✕" name="wappClose" />
            </button>
          </div>
          <OptionGroup
            className="myday-checkin-modes"
            label={t('myday.checkin.modeLabel')}
            value={mode}
            onChange={switchMode}
            options={(['morning', 'midday', 'evening'] as const).map((m) => ({
              value: m,
              label: t(`myday.checkin.modes.${m}`),
            }))}
          />
        </div>

        <div className="myday-modal-body myday-checkin-body">
          {phase === 'intro' && (
            <div className="myday-checkin-intro">
              <div className="myday-checkin-hero-copy">
                <strong>{personName ? t('myday.checkin.morningHello', { name: personName }) : t('myday.checkin.morningHelloAll')}</strong>
                <p className="muted">{t('myday.checkin.morningSub', { n: openItems.length })}</p>
              </div>

              {(weatherText || todayFirstEvent || mealText || birthdayText) && (
                <div className="myday-checkin-facts">
                  {weatherText && <span className="myday-context-chip">{weatherText}</span>}
                  {todayFirstEvent && (
                    <span className="myday-context-chip">
                      {todayFirstEvent.allDay ? todayFirstEvent.title : `${fmtTime(todayFirstEvent.start)} · ${todayFirstEvent.title}`}
                    </span>
                  )}
                  {mealText && <span className="myday-context-chip">{mealText}</span>}
                  {birthdayText && <span className="myday-context-chip">{birthdayText}</span>}
                </div>
              )}

              <div className="myday-checkin-quick">
                <label htmlFor="myday-brief-add" className="muted small">
                  {t('myday.checkin.quickAddLabel')}
                </label>
                <div className="myday-quick-row">
                  <input
                    id="myday-brief-add"
                    type="text"
                    maxLength={160}
                    value={quickText}
                    placeholder={t('myday.quickPlaceholder')}
                    onChange={(e) => setQuickText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleQuickAdd();
                      }
                    }}
                  />
                  <button type="button" className="btn primary" disabled={!quickText.trim()} onClick={handleQuickAdd}>
                    <GlyphIcon glyph="+" name="wappPlus" />
                  </button>
                </div>
                {summary.added > 0 && <span className="muted small">{t('myday.checkin.addedCount', { n: summary.added })}</span>}
              </div>

              <div className="myday-checkin-intro-actions">
                {openItems.length > 0 ? (
                  <button
                    type="button"
                    className="btn primary myday-checkin-start"
                    onClick={() => {
                      haptic('tap');
                      setQueueIds(openItems.map((x) => x.id));
                      setIndex(0);
                      setPhase('cards');
                    }}
                  >
                    {t('myday.checkin.startReview', { n: openItems.length })}
                  </button>
                ) : (
                  <button type="button" className="btn primary myday-checkin-start" onClick={handleFinish}>
                    {t('myday.checkin.morningFinish')}
                  </button>
                )}
              </div>
            </div>
          )}

          {phase === 'cards' && currentCard && (
            <div className="myday-card-stage">
              <div className="myday-card-progress muted small">
                <span>{t('myday.checkin.cardCounter', { current: processedCount + 1, total: Math.max(1, queueIds.length) })}</span>
                <span className="myday-swipe-legend" aria-label={t('myday.checkin.swipeHint')}>
                  <span className="myday-swipe-cue is-left">{t('myday.checkin.swipeLeftLabel')}</span>
                  <span aria-hidden="true">·</span>
                  <span className="myday-swipe-cue is-right">{t('myday.checkin.swipeRightLabel')}</span>
                </span>
              </div>

              <div className="myday-card-deck">
                {remainingQueue.length > 1 && <div className="myday-card-ghost" aria-hidden="true" />}
                <div
                  className={`myday-review-card ${dragX > 40 || exitDir === 'right' ? 'is-swipe-done' : dragX < -40 || exitDir === 'left' ? 'is-swipe-defer' : ''} ${exitDir ? `is-exiting-${exitDir}` : ''}`}
                  style={{
                    transform: exitDir ? undefined : dragX ? `translateX(${dragX}px) rotate(${dragX * 0.04}deg)` : undefined,
                  }}
                  onPointerDown={onCardPointerDown}
                  onPointerMove={onCardPointerMove}
                  onPointerUp={onCardPointerUp}
                  onPointerCancel={() => {
                    dragStart.current = null;
                    setDragX(0);
                  }}
                >
                  {(dragX > 24 || exitDir === 'right') && (
                    <span
                      className="myday-swipe-stamp is-done"
                      style={{ opacity: exitDir === 'right' ? 1 : Math.min(1, (dragX - 24) / 60) }}
                      aria-hidden="true"
                    >
                      ✓ {t('myday.checkin.markDone')}
                    </span>
                  )}
                  {(dragX < -24 || exitDir === 'left') && (
                    <span
                      className="myday-swipe-stamp is-defer"
                      style={{ opacity: exitDir === 'left' ? 1 : Math.min(1, (-dragX - 24) / 60) }}
                      aria-hidden="true"
                    >
                      {currentCard.canMoveDate ? t('myday.checkin.moveTomorrow') : t('myday.checkin.snoozeToday')}
                    </span>
                  )}
                  <div className="myday-review-card-top">
                    <span className="myday-source-pill">
                      <GlyphIcon glyph={currentCard.emoji} name={currentCard.iconName} />
                      <span>{t(`myday.sources.${currentCard.source}`)}</span>
                    </span>
                    {currentCard.overdue ? (
                      <span className="myday-badge late">{t('myday.overdue')}</span>
                    ) : currentCard.time ? (
                      <span className="myday-badge">{currentCard.time}</span>
                    ) : (
                      <span className="myday-badge">{t(`myday.buckets.${currentCard.bucket}`)}</span>
                    )}
                  </div>

                  <div className="myday-review-card-main">
                    {currentCard.objectColor && (
                      <span className="myday-obj-dot" style={{ background: currentCard.objectColor }} aria-hidden="true" />
                    )}
                    <h3>{currentCard.title}</h3>
                    {currentCard.subtitle && <p className="muted">{currentCard.subtitle}</p>}
                  </div>

                  {currentCard.memberIds.length > 0 && (
                    <div className="myday-review-card-foot">
                      <AvatarStack members={membersOf(currentCard.memberIds)} size={26} />
                    </div>
                  )}
                </div>
              </div>

              <div className="myday-card-actions">
                <button
                  type="button"
                  className="btn myday-act-defer"
                  disabled={Boolean(exitDir)}
                  onClick={() => handleDeferCard(currentCard)}
                >
                  <span aria-hidden="true">←</span>
                  <span>
                    {currentCard.canMoveDate ? t('myday.checkin.moveTomorrow').replace(/^→\s*/, '') : t('myday.checkin.snoozeToday')}
                  </span>
                </button>
                {canShiftNow ? (
                  <button
                    type="button"
                    className="btn myday-act-later"
                    disabled={Boolean(exitDir)}
                    onClick={() => handleShiftLater(currentCard)}
                  >
                    {t('myday.checkin.laterToday')}
                  </button>
                ) : (
                  <button type="button" className="btn myday-act-keep" disabled={Boolean(exitDir)} onClick={handleKeepCard}>
                    {mode === 'morning' ? t('myday.checkin.keepToday') : t('myday.checkin.skipCard')}
                  </button>
                )}
                <button
                  type="button"
                  className="btn primary myday-act-done"
                  disabled={Boolean(exitDir)}
                  onClick={() => handleCompleteCard(currentCard)}
                >
                  <GlyphIcon glyph="✓" name="wappCheck" />
                  <span>{t('myday.checkin.markDone')}</span>
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            </div>
          )}

          {phase === 'summary' && (
            <div className="myday-checkin-summary">
              <DayRing done={doneItems.length} total={totalToday} color={ringColor} size={136} strokeWidth={10} celebrate />
              <div className="myday-summary-copy">
                <strong>{t(`myday.checkin.summaryTitle.${mode}`)}</strong>
                <p className="muted">
                  {t('myday.checkin.summaryStats', {
                    done: doneItems.length,
                    total: totalToday,
                  })}
                </p>
              </div>

              {(summary.completed > 0 || summary.moved > 0 || summary.snoozed > 0 || summary.added > 0) && (
                <div className="myday-summary-pills">
                  {summary.completed > 0 && <span className="myday-badge ok">{t('myday.checkin.pillDone', { n: summary.completed })}</span>}
                  {summary.moved > 0 && <span className="myday-badge">{t('myday.checkin.pillMoved', { n: summary.moved })}</span>}
                  {summary.snoozed > 0 && <span className="myday-badge">{t('myday.checkin.pillSnoozed', { n: summary.snoozed })}</span>}
                  {summary.added > 0 && <span className="myday-badge">{t('myday.checkin.pillAdded', { n: summary.added })}</span>}
                </div>
              )}

              {mode === 'evening' && doneBreakdown.length > 0 && (
                <div className="myday-summary-breakdown">
                  <div className="muted small">{t('myday.checkin.doneBreakdown')}</div>
                  <div className="myday-checkin-facts">
                    {doneBreakdown.map(([src, n]) => (
                      <span key={src} className="myday-context-chip">
                        {n}× {t(`myday.sources.${src}`)}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {mode === 'evening' && (
                <div className="myday-tomorrow-peek">
                  <div className="muted small">{t('myday.checkin.tomorrowPeek')}</div>
                  <p>
                    {t('myday.checkin.tomorrowTasks', { n: tomorrowTaskCount })}
                    {tomorrowFirstEvent
                      ? ` · ${
                          tomorrowFirstEvent.allDay
                            ? tomorrowFirstEvent.title
                            : `${fmtTime(tomorrowFirstEvent.start)} ${tomorrowFirstEvent.title}`
                        }`
                      : ''}
                  </p>
                </div>
              )}

              <button type="button" className="btn primary myday-checkin-start" onClick={handleFinish}>
                {t(`myday.checkin.finishBtn.${mode}`)}
              </button>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

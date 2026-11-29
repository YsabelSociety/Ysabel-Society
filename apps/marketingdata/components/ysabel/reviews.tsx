'use client';
import {useEffect, useState} from 'react';
import {MapPin, MessageSquareText, MessagesSquare} from 'lucide-react';
import type {Range} from '@/lib/analytics';
import type {DashboardJump} from '@/lib/dashboard-navigation';
import {reviewLocation, reviewVenues, type ReviewSource} from '@/lib/reviews-navigation';
import {deferredSection} from './deferred-section';
import {VisitedPanel} from './visited-panel';
import styles from './reviews.module.css';

const GoogleReviews = deferredSection('Google reviews', () => import('./community').then(module => ({default: module.GoogleReviews})));
const SevenRoomsReviews = deferredSection('SevenRooms reviews', () => import('./sevenrooms').then(module => ({default: module.SevenRoomsReviews})));
const SocialMediaSentiment = deferredSection('Social media sentiment', () => import('./social-sentiment'));
const venueNames: Record<string, string> = {all:'All Ysabel', asian:'Ysabel Asian', italian:'Ysabel Italian', garden:'Ysabel Garden'};
const initial = () => reviewLocation(typeof location === 'undefined' ? '' : location.search);

export default function Reviews({range, timezone, navigation}: {range:Range; timezone:string; navigation?:DashboardJump|null}) {
  const [source, setSource] = useState<ReviewSource>(() => initial().source);
  const [venue, setVenue] = useState(() => initial().venue);
  const [month, setMonth] = useState(() => initial().month);

  useEffect(() => {
    const read = () => {
      const selected = reviewLocation(location.search);
      setSource(selected.source); setVenue(selected.venue); setMonth(selected.month);
    };
    window.addEventListener('popstate', read);
    window.addEventListener('hashchange', read);
    return () => { window.removeEventListener('popstate', read); window.removeEventListener('hashchange', read); };
  }, []);

  useEffect(() => {
    if (navigation?.page === 'Reviews') setSource(navigation.channel === 'SevenRooms' ? 'sevenrooms' : 'google');
  }, [navigation?.id]);

  useEffect(() => {
    const url = new URL(location.href);
    // Retained review panels must not rewrite another category's navigation.
    let section = '';
    try { section = decodeURIComponent(url.hash.slice(1)); } catch { return; }
    if (section !== 'Reviews') return;
    url.searchParams.set('reviews_source', source);
    if (source === 'sevenrooms') {
      url.searchParams.set('reviews_venue', venue);
      url.searchParams.set('reviews_month', month);
    }
    history.replaceState(history.state, '', url);
  }, [source, venue, month]);

  return <section className={styles.hub} aria-label="Reviews workspace">
    <div className={styles.toolbar}>
      <nav className={styles.sources} aria-label="Review sources">
        <button type="button" aria-pressed={source === 'google'} onClick={() => setSource('google')}><MapPin size={18} aria-hidden="true"/><span>Google Business</span></button>
        <button type="button" aria-pressed={source === 'sevenrooms'} onClick={() => setSource('sevenrooms')}><MessageSquareText size={18} aria-hidden="true"/><span>SevenRooms</span></button>
        <button type="button" aria-pressed={source === 'social'} onClick={() => setSource('social')}><MessagesSquare size={18} aria-hidden="true"/><span>Social media sentiment</span></button>
      </nav>
      {source === 'sevenrooms' && <label className={styles.venue}>Venue<select aria-label="Review venue" value={venue} onChange={event => setVenue(event.target.value)}>{reviewVenues.map(value => <option key={value} value={value}>{venueNames[value]}</option>)}</select></label>}
    </div>
    <VisitedPanel active={source === 'google'}><div data-dashboard-metric="reviews" data-dashboard-channel="Google Business" tabIndex={-1}><GoogleReviews range={range} timezone={timezone}/></div></VisitedPanel>
    <VisitedPanel active={source === 'sevenrooms'}><SevenRoomsReviews venue={venue} month={month} onMonthChange={setMonth}/></VisitedPanel>
    <VisitedPanel active={source === 'social'}><SocialMediaSentiment/></VisitedPanel>
  </section>;
}

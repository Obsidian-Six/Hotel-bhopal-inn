import React from 'react';
import { useSearchParams } from 'react-router-dom';
import TeamMount from '@/team/TeamMount';

// /team/print?s=fd_am|fd_pm|supervisor|housekeeping|kitchen|all — blank daily papers to print
export default function TeamPrint() {
  const [q] = useSearchParams();
  return <div className="min-h-screen bg-[#f4f3ef]"><TeamMount mode="print" print={q.get('s') || 'all'} /></div>;
}

import React from 'react';
import TeamMount from '@/team/TeamMount';

// Super Admin → Staff Team: who updated what and when, missed updates, daily papers, problems, food bills, 7-day score.
export default function StaffTeam() {
  return <TeamMount mode="owner" />;
}

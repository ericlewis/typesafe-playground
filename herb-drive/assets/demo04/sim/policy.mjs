// The only place Jev's answers turn into a command. Deliberately tiny and explicit:
// the manoeuvre Jev chose is executed, and the speed limit Jev chose is the cruising target.
export const MANEUVER_LABELS = {
  cruise: 'Cruise at the limit', follow: 'Follow the car ahead', creep: 'Creep forward', stop: 'Stop at the line',
  overtake: 'Overtake on the left', return_right: 'Return to the right lane', abort_overtake: 'Abort the pass', emergency_brake: 'Emergency brake'
};
export function decisionFromAnswers(answers) {
  return { maneuver: answers.maneuver.choice, pace: Number(answers.pace.choice) };
}

export function passEntryAllowed(state) {
  const {lead, overtake_estimate: pass} = state;
  return state.ego.lane_status === 'centred in right lane' &&
    lead?.status === 'moving' && lead.gap_class !== 'far' &&
    !state.blind_spots.left.occupied && pass?.possible === true &&
    ['moderate surplus', 'large surplus'].includes(pass.margin_class) &&
    pass.centre_line_conflict === 'none' && pass.crossing_conflict === 'none' &&
    pass.speed_sign_conflict === 'none';
}

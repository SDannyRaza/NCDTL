export const WEEK_FOUR_TITLE='Optical Payload, Communication & Mission Operations';

export function normalizeWeekFourTitle(value) {
  return value.replace(/Optical Payload,\s*Communication\s*(&amp;|&)\s*OBSW(?: Simulator)?/gi,
    (_,amp)=>WEEK_FOUR_TITLE.replace('&',amp));
}

export function courseSourceLabel(name) {
  if(name==='NCDTL_T04_Week4_Payload_Communication_OBSW_Simulator.docx')return 'Task 04 · '+WEEK_FOUR_TITLE;
  if(name==='NCDTL_L04_Payload_Communication_OBSW.pdf')return 'Lecture 04 · '+WEEK_FOUR_TITLE;
  return name;
}

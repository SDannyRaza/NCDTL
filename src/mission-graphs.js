export const trackingGraphs=[
  ['Sky elevation and mount pitch','°',[['elevation_deg','Satellite elevation'],['mount_el_deg','Mount pitch']]],
  ['Achieved azimuth and pointing error','°',[['mount_az_deg','Mount azimuth'],['tracking_error_deg','Pointing error']]],
  ['Directional RF margin','dB',[['ground_down_margin_dB','Downlink'],['ground_up_margin_dB','Uplink']]],
  ['Slant range','km',[['range_km','Satellite range']]]
];

export const payloadGraphs=[
  ['Target pointing error','°',[['target_error_deg','Scheduled target']]],
  ['Target solar elevation','°',[['target_sun_deg','Target illumination']]],
  ['Optical acquisition','0 / 1',[['capture_eligible','Capture guards pass'],['pakistan_window','Pakistan within camera reach']]]
];

export const deliveryGraphs=[
  ['Received image bytes','B',[['received_B','Unique bytes received'],['automatic_housekeeping_B','Housekeeping received']]],
  ['Onboard image storage','B',[['onboard_B','Onboard'],['reserved_B','Reserved for capture']]],
  ['Link availability','0 / 1',[['station_visible','Above station mask'],['uplink_eligible','Command uplink'],['image_eligible','Image downlink']]],
  ['Radio and camera load','W',[['radio_W','Radio'],['camera_W','Camera']]]
];

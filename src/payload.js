// XCAM C3D standard WFI lens; conservative circular inscribed FOV.
export const PAYLOAD=Object.freeze({name:'XCAM C3D',width:1280,height:1024,pitchUm:5.3,focalMm:9.6,peakW:.845,massG:85,dim:[95,91,27],source:'https://xcamscientific.com/c3d-cubesat-camera',datasheet:'https://satcatalog.s3.amazonaws.com/components/776/SatCatalog_-_XCAM_-_C3D_CubeSat_Camera_-_Datasheet.pdf'});
export const halfFovX=Math.atan(PAYLOAD.width*PAYLOAD.pitchUm/1000/(2*PAYLOAD.focalMm));
export const halfFovY=Math.atan(PAYLOAD.height*PAYLOAD.pitchUm/1000/(2*PAYLOAD.focalMm));
export const halfFov=Math.min(halfFovX,halfFovY);
export const gsdAt=h=>h*PAYLOAD.pitchUm/PAYLOAD.focalMm;
export const frameBytes=PAYLOAD.width*PAYLOAD.height;

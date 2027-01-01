// A chosen picture becomes a small square JPEG on the creator's own device; the original file is never sent.
export const photoSide=240,photoLimit=40000;
export async function makePhoto(file){
 if(!file?.type.startsWith('image/')||file.size>20e6)throw Error('20MB 이하의 사진 파일을 선택하세요.');
 const url=URL.createObjectURL(file),img=new Image();
 try{
  img.src=url;
  try{await img.decode()}catch{throw Error('이 사진은 열 수 없습니다. JPG나 PNG 사진을 선택하세요.')}
  const w=img.naturalWidth,h=img.naturalHeight,side=Math.min(w,h);
  if(side<40)throw Error('사진이 너무 작습니다. 더 큰 사진을 선택하세요.');
  const canvas=document.createElement('canvas'),g=canvas.getContext('2d');canvas.width=canvas.height=photoSide;
  g.fillStyle='#1d2738';g.fillRect(0,0,photoSide,photoSide);g.imageSmoothingQuality='high';
  // Faces are usually near the top of a tall picture.
  g.drawImage(img,(w-side)/2,(h-side)*.15,side,side,0,0,photoSide,photoSide);
  for(const quality of [.84,.7,.55,.4]){const data=canvas.toDataURL('image/jpeg',quality);if(data.length<=photoLimit)return data}
  throw Error('사진을 줄이지 못했습니다. 다른 사진을 선택하세요.');
 }finally{URL.revokeObjectURL(url)}
}

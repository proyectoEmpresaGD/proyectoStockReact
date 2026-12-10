export async function resizeImage(file) {
  if (!file || (file.type && !file.type.startsWith('image/'))) throw new Error('Selecciona una foto JPG, PNG o WebP de la tarjeta.');
  const objectURL=URL.createObjectURL(file);
  try {
    const image=new Image();
    await new Promise((resolve,reject)=>{
      image.onload=resolve;
      image.onerror=()=>reject(new Error('No se puede abrir esa foto. Prueba con una imagen JPG o haz otra fotografía de la tarjeta.'));
      image.src=objectURL;
    });
    if (!image.width || !image.height) throw new Error('La imagen no contiene dimensiones válidas.');
    // Reducir la transferencia a la tablet y respetar el límite del endpoint OCR.
    let maxSide=1280;
    for (let attempt=0;attempt<5;attempt++) {
      const scale=Math.min(1,maxSide/Math.max(image.width,image.height));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(image.width*scale));
      canvas.height=Math.max(1,Math.round(image.height*scale));
      const ctx=canvas.getContext('2d');
      if(!ctx) throw new Error('Esta tablet no puede procesar la fotografía. Utiliza los campos manuales.');
      ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const data=canvas.toDataURL('image/jpeg',attempt<2?0.74:0.65);
      if(data.startsWith('data:image/jpeg;base64,') && data.length<670000) return {name:'tarjeta.jpg',data};
      maxSide=Math.round(maxSide*0.78);
    }
    throw new Error('La foto es demasiado grande. Acerca la tarjeta y vuelve a hacer una foto más nítida.');
  } finally { URL.revokeObjectURL(objectURL); }
}


export function clipboardImage(clipboardData) {
  return Array.from(clipboardData?.items || []).find(item => item.kind === 'file' && item.type.startsWith('image/'))?.getAsFile()
    || Array.from(clipboardData?.files || []).find(file => !file.type || file.type.startsWith('image/'));
}

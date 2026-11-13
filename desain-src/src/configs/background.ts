export const TransparentFill = 'rgba(0,0,0,0)'
export const MinSize = 30
export const MaxSize = 800
export const Padding = 50000

export const DesignUnitMode = [
  {id: 0, name: 'mm'}, 
  {id: 1, name: 'px'}, 
]

export const DesignSizeMode = [
  {id: 0, name: 'Kartu nama', disabled: false}, 
  {id: 1, name: 'Satu halaman', disabled: false}, 
  {id: 2, name: 'Bebas', disabled: true}
]

export const BackgroundFillMode = [
  {id: 0, name: 'Warna polos'}, 
  {id: 1, name: 'Gambar'}, 
  {id: 2, name: 'Gradasi'},
  {id: 3, name: 'Gradasi mesh'},
  {id: 4, name: 'Pola bentuk'},
  {id: 5, name: 'Otomatis'},
]

// 上传图片
export const BackgroundFillImageMode = [
  {id: 'contain', name: 'Pas'}, 
  {id: 'repeat', name: 'Ulang'}, 
  {id: 'cover', name: 'Penuhi'},
]

// 渐变色
export const BackgroundFillGradientMode = [
  {id: 0, name: 'Gradasi lurus', value: 'linear'}, 
  {id: 1, name: 'Gradasi lingkar', value: 'radial'}, 
]

// 网格图片
export const BackgroundFillGridMode = [
  {id: 0, name: 'Gradasi', value: 'interpolateLinear'}, 
  {id: 1, name: 'Kilau', value: 'sparkle'}, 
  {id: 2, name: 'Bayangan', value: 'shadows'},
]

import { ref } from 'vue'
import { saveAs } from 'file-saver'
import { storeToRefs } from 'pinia'
import { useFabricStore, useTemplatesStore } from '@/store'
import { WorkSpaceThumbType, WorkSpaceClipType, WorkSpaceCommonType, WorkSpaceSafeType, propertiesToInclude } from '@/configs/canvas'
import { ImageFormat, StaticCanvas } from 'fabric'
import { downloadSVGFile, downloadLinkFile } from '@/utils/download'
import { changeDpiDataUrl } from 'changedpi'
import useCanvas from '@/views/Canvas/useCanvas'
import useCenter from '@/views/Canvas/useCenter'
import { exportFile } from '@/api/file'
import { simpanSekarang } from '@/utils/simpanDesain'
import { ElementNames } from '@/types/elements'

export default () => {
  
  const Exporting = ref(false)
  const { showClip, showSafe } = storeToRefs(useFabricStore())
  const { currentTemplate, templateCanvas, templates } = storeToRefs(useTemplatesStore())
  // Gambar halaman yang sedang dibuka (ukuran asli dalam piksel)
  const ambilGambar = (format: ImageFormat, quality: number, ignoreClip = true) => {
    const [ canvas ] = useCanvas()
    const { left, top, width, height } = useCenter()
    const zoom = canvas.getZoom()
    const viewportTransform = canvas.viewportTransform
    const activeObject = canvas.getActiveObject()
    let ignoreObjects = canvas.getObjects().filter(obj => WorkSpaceCommonType.includes(obj.id))
    if (format === 'jpeg') {
      ignoreObjects = canvas.getObjects().filter(obj => WorkSpaceThumbType.includes(obj.id))
    }
    if (ignoreClip) {
      ignoreObjects.map(item => item.set({visible: false}))
      canvas.renderAll()
    }
    if (activeObject) canvas.discardActiveObject()
    canvas.getObjects().filter(item => item.type === ElementNames.REFERENCELINE && item.visible === true).map(item => item.set({visible: false}))
    canvas.set({background: 'rgba(255,255,255,0)'})
    canvas.renderAll()
    const result = canvas.toDataURL({
      multiplier: 1 / zoom,
      quality: quality,
      format: format,
      width: width * zoom,
      height: height * zoom,
      left: left * zoom + viewportTransform[4],
      top: top * zoom + viewportTransform[5]
    })
    ignoreObjects.map(item => item.set({visible: true}))
    canvas.getObjects().filter(obj => obj.id === WorkSpaceClipType).map(item => item.set({visible: showClip.value}))
    canvas.getObjects().filter(obj => obj.id === WorkSpaceSafeType).map(item => item.set({visible: showSafe.value}))
    if (activeObject) canvas.setActiveObject(activeObject)
    canvas.getObjects().filter(item => item.type === ElementNames.REFERENCELINE && item.visible === false).map(item => item.set({visible: true}))
    canvas.renderAll()
    return { dataURL: result, width, height }
  }

  // Jalankan untuk tiap halaman (semua) atau halaman ini saja, lalu kembali ke halaman semula
  const tiapHalaman = async <T>(rangeType: string, kerja: (urutan: number) => T | Promise<T>): Promise<T[]> => {
    const store = useTemplatesStore()
    if (rangeType !== 'all' || templates.value.length <= 1) return [await kerja(store.templateIndex)]
    await simpanSekarang()
    const asal = store.templateIndex
    const hasil: T[] = []
    for (let i = 0; i < templates.value.length; i++) {
      store.setTemplateIndex(i)
      await store.renderTemplate()
      hasil.push(await kerja(i))
    }
    store.setTemplateIndex(asal)
    await store.renderTemplate()
    return hasil
  }

  const namaFile = () => `olelaa-desain-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}`

  // 导出图片
  const exportImage = async (format: ImageFormat, quality: number, dpi: number, ignoreClip = true, rangeType = 'current') => {
    Exporting.value = true
    try {
      const nama = namaFile()
      const banyak = rangeType === 'all' && templates.value.length > 1
      await tiapHalaman(rangeType, (i) => {
        const { dataURL } = ambilGambar(format, quality, ignoreClip)
        const ext = format === 'jpeg' ? 'jpg' : format
        saveAs(changeDpiDataUrl(dataURL, dpi), banyak ? `${nama}-hal${i + 1}.${ext}` : `${nama}.${ext}`)
      })
    } finally {
      Exporting.value = false
    }
  }

  const getSVGData = () => {
    const [ canvas ] = useCanvas()
    const { left, top, width, height } = useCenter()
    canvas.getObjects().filter(item => item.type === ElementNames.REFERENCELINE && item.visible === true).map(item => item.set({visible: false}))
    canvas.renderAll()
    const data = canvas.toSVG({
      viewBox: {
        x: left,
        y: top,
        width: width,
        height: height,
      },
      width: width + 'px',
      height: height + 'px'
    }, (element) => element)
    canvas.getObjects().filter(item => item.type === ElementNames.REFERENCELINE && item.visible === false).map(item => item.set({visible: true}))
    canvas.renderAll()
    return data
  }

  const getJSONData = () => {
    const [ canvas ] = useCanvas()
    const serializer = canvas.toObject(propertiesToInclude)
    serializer.workSpace = currentTemplate.value.workSpace
    serializer.zoom = currentTemplate.value.zoom
    serializer.width = currentTemplate.value.width
    serializer.height = currentTemplate.value.height
    // console.log(JSON.stringify(serializer));
    
    return serializer
  }

  const exportSVG = () => {
    const [ canvas ] = useCanvas()
    const ignoreObjects = canvas.getObjects().filter(obj => WorkSpaceThumbType.includes(obj.id))
    ignoreObjects.map(item => item.set({visible: false}))
    canvas.renderAll()
    const data = getSVGData()
    downloadSVGFile(data, `${namaFile()}.svg`)
    ignoreObjects.map(item => item.set({visible: true}))
    canvas.getObjects().filter(obj => obj.id === WorkSpaceClipType).map(item => item.set({visible: showClip.value}))
    canvas.getObjects().filter(obj => obj.id === WorkSpaceSafeType).map(item => item.set({visible: showSafe.value}))
    canvas.renderAll()
  }

  // 导出PDF (dibuat di laptop ini, tanpa server): tiap halaman jadi satu halaman PDF seukuran desain
  const exportPDF = async (rangeType: string) => {
    Exporting.value = true
    try {
      const { jsPDF } = await import('jspdf')
      let pdf: InstanceType<typeof jsPDF> | null = null
      await tiapHalaman(rangeType, () => {
        const { dataURL, width, height } = ambilGambar('jpeg', 0.92, true)
        const arah = width > height ? 'landscape' : 'portrait'
        if (!pdf) pdf = new jsPDF({ orientation: arah, unit: 'px', format: [width, height], hotfixes: ['px_scaling'] })
        else pdf.addPage([width, height], arah)
        pdf.addImage(dataURL, 'JPEG', 0, 0, width, height)
      })
      if (pdf) (pdf as InstanceType<typeof jsPDF>).save(`${namaFile()}.pdf`)
    } finally {
      Exporting.value = false
    }
  }

  // 导出PSD
  const exportPSD = async () => {
    convertFile('psd')
  }

  const convertFile = async (filetype: string, rangeType?: string) => {
    Exporting.value = true
    const svgData: string[] = []
    if (rangeType === 'all') {
      for (let i = 0; i < templates.value.length; i++) {
        const template = templates.value[i]
        const width = template.width / template.zoom
        const height = template.height / template.zoom
        const thumpCanvas = templateCanvas.value.get(template.id) as StaticCanvas
        thumpCanvas.getObjects().filter(item => item.type === ElementNames.REFERENCELINE && item.visible === true).map(item => item.set({visible: false}))
        const svg = thumpCanvas.toSVG({
          viewBox: {
            x: 0,
            y: 0,
            width: width,
            height: height,
          },
          width: width + 'px',
          height: height + 'px'
        }, (element) => element)
        svgData.push(btoa(unescape(encodeURIComponent(svg))))
        thumpCanvas.getObjects().filter(item => item.type === ElementNames.REFERENCELINE && item.visible === false).map(item => item.set({visible: true}))
      }
    } 
    else {
      svgData.push(btoa(unescape(encodeURIComponent(getSVGData()))))
    }
    const content = {
      data: svgData,
      filetype,
      width: currentTemplate.value.width / currentTemplate.value.zoom,
      height: currentTemplate.value.height / currentTemplate.value.zoom,
    }
    const result = await exportFile(content)
    if (result && result.data.link) {
      downloadLinkFile(result.data.link, `yft-design-${Date.now()}.${filetype}`)
    }
    Exporting.value = false
  }

  // 导出json
  const exportJSON = () => {
    const serializer = getJSONData()
    const blob = new Blob([JSON.stringify(serializer)])
    saveAs(blob, `${namaFile()}.json`)
  }

  return {
    exportImage,
    exportPDF,
    exportPSD,
    exportJSON,
    exportSVG,
    getJSONData,
    getSVGData,
    Exporting
  }
}
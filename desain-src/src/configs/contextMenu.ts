import { ContextMenu } from '@/components/Contextmenu/types'
import { ElementNames, AlignCommand, LayerCommand } from '@/types/elements'
import { storeToRefs } from 'pinia'
import { useMainStore } from '@/store'
import useHandleElement from '@/hooks/useHandleElement'
import useHandleTool from '@/hooks/useHandleTool'



export const contextMenuThumbnails = (): ContextMenu[] => {
  const { pasteElement } = useHandleElement()
  return [
    {
      text: 'Tempel',
      subText: 'Ctrl + V',
      handler: pasteElement,
    },
    {
      text: 'Pilih semua',
      subText: 'Ctrl + A',
      // handler: selectAllSlide,
    },
    {
      text: 'Halaman baru',
      subText: 'Enter',
      // handler: createSlide,
    },
    {
      text: 'Pratinjau',
      subText: 'F5',
      // handler: enterScreeningFromStart,
    },
  ]
}

export const contextMenus = (): ContextMenu[] => {
  const { lockElement, deleteElement, cutElement, copyElement, pasteElement, uncombineElements, combineElements, resetElements } = useHandleElement()
  const { alignElement, layerElement } = useHandleTool()
  const { canvasObject } = storeToRefs(useMainStore())
  const element = canvasObject.value
  if (!element) {
    return [
      {
        text: 'Tempel',
        subText: 'Ctrl + V',
        // handler: pasteSlide,
        handler: pasteElement,
      },
      {
        text: 'Pilih semua',
        subText: 'Ctrl + A',
        // handler: selectAllSlide,
      },
      {
        text: 'Penggaris',
        // handler: createSlide,
      },
      {
        text: 'Kisi',
        // handler: enterScreeningFromStart,
      },
      {
        text: 'Atur ulang',
        handler: resetElements,
      },
    ]
  }
  if (element.lockMovementX && element.lockMovementY) {
    return [{
      text: 'Buka kunci', 
      handler: () => lockElement(element.id, false),
    }]
  }

  return [
    {
      text: 'Potong',
      subText: 'Ctrl + X',
      handler: cutElement,
    },
    {
      text: 'Salin',
      subText: 'Ctrl + C',
      handler: copyElement,
    },
    {
      text: 'Tempel',
      subText: 'Ctrl + V',
      handler: pasteElement,
    },
    { divider: true },
    {
      text: 'Tengah mendatar',
      handler: () => alignElement(AlignCommand.HORIZONTAL),
      children: [
        { text: 'Tengah tegak', handler: () => alignElement(AlignCommand.CENTER), },
        { text: 'Tengah mendatar', handler: () => alignElement(AlignCommand.HORIZONTAL) },
        { text: 'Rata kiri', handler: () => alignElement(AlignCommand.LEFT) },
        { text: 'Rata kanan', handler: () => alignElement(AlignCommand.RIGHT) },
      ],
    },
    {
      text: 'Tengah tegak',
      handler: () => alignElement(AlignCommand.VERTICAL),
      children: [
        { text: 'Tengah mendatar', handler: () => alignElement(AlignCommand.CENTER) },
        { text: 'Tengah tegak', handler: () => alignElement(AlignCommand.VERTICAL) },
        { text: 'Rata atas', handler: () => alignElement(AlignCommand.TOP) },
        { text: 'Rata bawah', handler: () => alignElement(AlignCommand.BOTTOM) },
      ],
    },
    { divider: true },
    {
      text: 'Paling depan',
      // disable: props.isMultiSelect && !props.elementInfo.groupId,
      handler: () => layerElement(LayerCommand.TOP),
      children: [
        { text: 'Paling depan', handler: () => layerElement(LayerCommand.TOP) },
        { text: 'Maju satu', handler: () => layerElement(LayerCommand.UP) },
      ],
    },
    {
      text: 'Paling belakang',
      // disable: props.isMultiSelect && !props.elementInfo.groupId,
      handler: () => layerElement(LayerCommand.BOTTOM),
      children: [
        { text: 'Paling belakang', handler: () => layerElement(LayerCommand.BOTTOM) },
        { text: 'Mundur satu', handler: () => layerElement(LayerCommand.DOWN) },
      ],
    },
    { divider: true },
    {
      text: element.type === ElementNames.GROUP ? 'Pisahkan' : 'Gabungkan',
      subText: 'Ctrl + G',
      handler: element.type === ElementNames.GROUP ? uncombineElements : combineElements,
      // hide: !props.isMultiSelect,
    },
    {
      text: 'Pilih semua',
      subText: 'Ctrl + A',
      // handler: selectAllElement,
    },
    {
      text: 'Kunci',
      subText: 'Ctrl + L',
      handler: () => lockElement(element.id, true),
    },
    {
      text: 'Hapus',
      subText: 'Delete',
      handler: () => deleteElement(element.id),
    },
  ]
}

export const contextMenusThumbnails = (): ContextMenu[] => {
  return [
    {
      text: 'Potong',
      subText: 'Ctrl + X',
      // handler: cutSlide,
    },
    {
      text: 'Salin',
      subText: 'Ctrl + C',
      // handler: copySlide,
    },
    {
      text: 'Tempel',
      subText: 'Ctrl + V',
      // handler: pasteSlide,
    },
    {
      text: 'Pilih semua',
      subText: 'Ctrl + A',
      // handler: selectAllSlide,
    },
    { divider: true },
    {
      text: 'Halaman baru',
      subText: 'Enter',
      // handler: createSlide,
    },
    {
      text: 'Salin halaman',
      subText: 'Ctrl + D',
      // handler: copyAndPasteSlide,
    },
    {
      text: 'Hapus halaman',
      subText: 'Delete',
      // handler: () => deleteSlide(),
    },
    { divider: true },
    {
      text: 'Pratinjau dari sini',
      subText: 'Shift + F5',
      // handler: enterScreening,
    },
  ]
}
import {
  displayNoticeArticle, editNoticeArticle, encodeNoticeArticle, validateNoticeArticle, type NoticeArticleData, type NoticeBlock,
} from '../../lib/noticeArticle'
import { getNoticeExternalUrl } from '../../lib/noticeResources'
import { uploadImage, validateImageFile } from '../../lib/storage'

type Photo = { file: File; savedUrl?: string }

// Object URLs are scoped to the open form. Reordered/duplicated photos share one upload.
export class NoticePhotoDrafts {
  private readonly files = new Map<string, Photo>()

  add(file: File) {
    const check = validateImageFile(file)
    if (!check.data) throw new Error(check.error)
    const url = URL.createObjectURL(file)
    this.files.set(url, { file })
    return url
  }

  validate(content: string) {
    return validateNoticeArticle(editNoticeArticle(content), this.files)
  }

  preview(article: NoticeArticleData) {
    return displayNoticeArticle(article, this.files)
  }

  imageUrl(value: string) {
    return this.files.has(value) ? value : getNoticeExternalUrl(value)
  }

  async prepare(content: string, important: boolean) {
    const article = editNoticeArticle(content)
    if (!important) article.importantUntil = ''
    const issue = validateNoticeArticle(article, this.files)
    if (issue) throw new Error(issue)
    for (const block of article.blocks) {
      if (block.type === 'image') {
        const photo = this.files.get(block.url)
        if (photo && !photo.savedUrl) {
          const result = await uploadImage({ file: photo.file, folder: 'notices' })
          if (!result.data) throw new Error('본문 사진을 저장하지 못했습니다. ' + result.error)
          const saved = getNoticeExternalUrl(result.data.publicUrl)
          if (!saved) throw new Error('올린 사진의 주소를 확인할 수 없습니다. 다시 시도해 주세요.')
          photo.savedUrl = saved
        }
        block.url = photo?.savedUrl ?? block.url
      }
      if (block.type === 'image' || block.type === 'link') {
        const url = getNoticeExternalUrl(block.url)
        if (!url) throw new Error('사진 또는 링크 주소를 확인해 주세요.')
        block.url = url
      }
    }
    return encodeNoticeArticle(article)
  }

  clear() {
    this.files.forEach((_, url) => URL.revokeObjectURL(url))
    this.files.clear()
  }
}

export const blockLabels = {
  paragraph: '본문', heading: '큰 제목', subheading: '작은 제목', quote: '인용문', callout: '강조 상자',
  bullet: '글머리 목록', numbered: '번호 목록', image: '사진', link: '링크 버튼', divider: '구분선',
} satisfies Record<NoticeBlock['type'], string>

export function emptyBlock(type: NoticeBlock['type']): NoticeBlock {
  if (type === 'divider') return { type }
  if (type === 'image') return { type, url: '', caption: '', alt: '' }
  if (type === 'link') return { type, text: '', url: '' }
  return { type, text: '' }
}

export const templates = [
  { name: '공연 안내', sections: ['공연 일시와 장소', '프로그램', '예매 안내'] },
  { name: '단원 모집', sections: ['모집 대상', '오디션 일정', '지원 방법'] },
  { name: '연습 공지', sections: ['모이는 시간과 장소', '연습할 곡', '준비물'] },
]

export function templateBlocks(index: number): NoticeBlock[] {
  return templates[index].sections.flatMap<NoticeBlock>((text, i) => [
    { type: 'heading', text },
    emptyBlock(i === 1 ? 'bullet' : 'paragraph'),
  ])
}

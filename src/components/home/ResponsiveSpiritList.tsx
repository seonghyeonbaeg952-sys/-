import { HOME_CONTENT_DEFAULTS_V2 } from '../../constants/homeContentV2'
import { useSampleLanguage } from '../../features/sample-language/useSampleLanguage'
import { OptimizedImage } from '../common/OptimizedImage'
import type { HomeContentV2 } from '../../types/homeContent'
import { HomeCopy } from './HomeCopy'
import { Button } from '../common/Button'
import { Container } from '../common/Container'
import '../../styles/home-responsive-spirit.css'

type ResponsiveSpiritListProps = {
  wrapper: HomeContentV2['spiritWrapper']
}

export function ResponsiveSpiritList({ wrapper }: ResponsiveSpiritListProps) {
  const { language } = useSampleLanguage()
  const posterAlt = wrapper.backgroundPosterUrl === HOME_CONTENT_DEFAULTS_V2.spiritWrapper.backgroundPosterUrl
    ? language === 'en'
      ? 'A black-and-white still of the choir singing from scores behind the orchestra'
      : '오케스트라 뒤에서 악보를 들고 노래하는 합창단의 흑백 공연 장면'
    : wrapper.responsiveTitle.trim() || wrapper.title
  const labels = [
    wrapper.responsiveLabel1,
    wrapper.responsiveLabel2,
    wrapper.responsiveLabel3,
    wrapper.responsiveLabel4,
  ]

  return (
    <section
      aria-labelledby="home-responsive-spirit-heading"
      className="flow-section home-section home-responsive-spirit"
      data-flow-section="spirit"
      id="home-responsive-spirit"
    >
      {wrapper.backgroundPosterUrl && (
        <div aria-hidden="true">
          <OptimizedImage
            alt={posterAlt}
            className="home-responsive-spirit__still"
            loading="lazy"
            objectFit="cover"
            src={wrapper.backgroundPosterUrl}
          />
        </div>
      )}
      <Container className="home-responsive-spirit__container">
        <p className="home-responsive-spirit__eyebrow">
          <HomeCopy sourceKey="home.spiritWrapper.responsiveEyebrow" text={wrapper.responsiveEyebrow} />
        </p>
        <h2
          className="home-responsive-spirit__title"
          id="home-responsive-spirit-heading"
        >
          <HomeCopy sourceKey="home.spiritWrapper.responsiveTitle" text={wrapper.responsiveTitle} />
        </h2>
        <p className="home-responsive-spirit__description">
          <HomeCopy sourceKey="home.spiritWrapper.responsiveDescription" text={wrapper.responsiveDescription} />
        </p>
        <ol
          aria-labelledby="home-responsive-spirit-heading"
          className="home-responsive-spirit__values"
        >
          {labels.map((label, index) => (
            <li className="home-responsive-spirit__value" key={index}>
              <span aria-hidden="true" className="home-responsive-spirit__number">
                {String(index + 1).padStart(2, '0')}
              </span>
              <span><HomeCopy sourceKey={`home.spiritWrapper.responsiveLabel${index + 1}`} text={label} /></span>
            </li>
          ))}
        </ol>
        <Button
          className="home-responsive-spirit__cta"
          focusTone="dark"
          href="/spirit"
          variant="gold"
        >
          <span><HomeCopy sourceKey="home.spiritWrapper.responsiveCtaLabel" text={wrapper.responsiveCtaLabel} /></span>
        </Button>
      </Container>
    </section>
  )
}

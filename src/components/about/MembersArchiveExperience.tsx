import { EditableLayout } from '../site-editor/EditableLayout'
import { SiteCopy } from '../site-editor/SiteCopy'
import { useSiteEditor } from '../site-editor/useSiteEditor'
import { useMemo, useRef, useState } from 'react'
import { useSampleLanguage } from '../../features/sample-language/useSampleLanguage'

import type { PublicMemberRow } from '../../types/cms'
import {
  filterPublicMembersForArchive,
  getPublicMemberName,
  groupPublicMembersForArchive,
  groupPublicStaffForArchive,
  partitionPublicMemberArchive,
  type MemberArchivePartFilter,
  type MemberArchiveStatusFilter,
} from '../../utils/memberName'
import { normalizePublicSearch } from '../../utils/publicSearch'
import '../../styles/members-archive.css'

interface MembersArchiveExperienceProps {
  headingLevel?: 'h1' | 'h2'
  members: PublicMemberRow[]
}

interface FilterOption<TValue extends string> {
  label: string
  value: TValue
}

type PublicMemberStatusFilter = Exclude<MemberArchiveStatusFilter, 'all'>

const statusFilters: Array<FilterOption<PublicMemberStatusFilter>> = [
  { label: '현단원', value: 'active' },
  { label: '역대단원', value: 'alumni' },
]

const partFilters: Array<FilterOption<MemberArchivePartFilter>> = [
  { label: '전체 파트', value: 'all' },
  { label: '스태프', value: 'staff' },
  { label: '반주자', value: 'accompanist' },
]

function MemberNameList({
  members,
  alumni = false,
}: Pick<MembersArchiveExperienceProps, 'members'> & { alumni?: boolean }) {
  const { language } = useSampleLanguage()

  return (
    <ul className={`members-archive__member-list${alumni ? ' members-archive__member-list--alumni' : ''}`}>
      {members.map((member) => (
        <li className="members-archive__member" key={member.id}>
          <div className="members-archive__member-copy">
            <strong>{getPublicMemberName(member, language)}</strong>
          </div>
        </li>
      ))}
    </ul>
  )
}

function StaffRoleGroups({
  groups,
  alumni = false,
}: {
  groups: ReturnType<typeof groupPublicStaffForArchive>
  alumni?: boolean
}) {
  const { copy: editorCopy } = useSiteEditor()

  return (
    <div className="members-archive__staff-roles">
      {groups.map(group => (
        <div key={group.key}>
          {group.key !== 'other' && <h4>{editorCopy('members', `members.staffRole.${group.key}`, group.label)}</h4>}
          <MemberNameList alumni={alumni} members={group.members} />
        </div>
      ))}
    </div>
  )
}

export function MembersArchiveExperience({
  headingLevel = 'h1',
  members,
}: MembersArchiveExperienceProps) {
  const { copy: editorCopy } = useSiteEditor()
  const { language } = useSampleLanguage()
  const [search, setSearch] = useState('')
  const searchInput = useRef<HTMLInputElement>(null)
  const query = normalizePublicSearch(search)
  const searchLabel = editorCopy('members', 'members.search.label', '단원 이름 검색')
  const clearSearch = () => {
    setSearch('')
    searchInput.current?.focus({ preventScroll: true })
  }
  const [statusFilter, setStatusFilter] =
    useState<PublicMemberStatusFilter>('active')
  const [partFilter, setPartFilter] =
    useState<MemberArchivePartFilter>('all')
  const selectedMembers = useMemo(
    () =>
      filterPublicMembersForArchive(members, statusFilter === 'alumni' ? 'all' : 'active', statusFilter === 'alumni' ? 'all' : partFilter),
    [members, partFilter, statusFilter],
  )
  // Search the same localized, disclosure-safe text that MemberNameList renders.
  const filteredMembers = useMemo(
    () => query
      ? selectedMembers.filter(member => normalizePublicSearch(getPublicMemberName(member, language)).includes(query))
      : selectedMembers,
    [language, query, selectedMembers],
  )
  const visibleGroups = useMemo(
    () =>
      statusFilter === 'alumni' || partFilter === 'staff' ? [] : groupPublicMembersForArchive(filteredMembers).filter(
        (group) => group.key !== 'staff' && group.members.length > 0,
      ),
    [filteredMembers, partFilter, statusFilter],
  )
  const staffGroups = useMemo(
    () => groupPublicStaffForArchive(filteredMembers),
    [filteredMembers],
  )
  const archive = useMemo(() => partitionPublicMemberArchive(filteredMembers), [filteredMembers])
  const Heading = headingLevel
  const ArchiveHeading = headingLevel === 'h1' ? 'h2' : 'h3'

  return (
    <section
      aria-labelledby="members-archive-title"
      className="members-archive"
      data-member-archive
      id="members"
    >
      <div className="members-archive__intro">
        <div className="members-archive__intro-inner">
          <div className="members-archive__intro-copy">
            <p className="members-archive__eyebrow"><SiteCopy page="members" id="members.membersArchiveExperience.english1" fallback={"MEMBER ARCHIVE / SEOUL"} /></p>
            <EditableLayout id="members.intro.title"><Heading className="members-archive__title" id="members-archive-title">
              <span><SiteCopy page="members" id="members.membersArchiveExperience.text1" fallback={"함께한 모든 이름이"} /></span>
              <span><SiteCopy page="members" id="members.membersArchiveExperience.text2" fallback={"지금의 합창단을 만듭니다."} /></span>
            </Heading></EditableLayout>
            <span aria-hidden="true" className="members-archive__title-rule" />
            <EditableLayout id="members.intro.description"><p className="members-archive__description"><SiteCopy page="members" id="members.membersArchiveExperience.text3" fallback={"2014년 창단 이후 서울모테트청소년합창단과 함께한 단원을 한 자리에서 소개합니다."} /><br /><SiteCopy page="members" id="members.membersArchiveExperience.text4" fallback={"현재 활동 중인 단원도 이 아카이브에 함께 기록됩니다."} /></p></EditableLayout>
          </div>

          <div
            aria-label={editorCopy("members", "members.membersArchiveExperience.english2", "All voices. One archive.")}
            className="members-archive__statement"
          >
            <p>
              <span><SiteCopy page="members" id="members.membersArchiveExperience.english3" fallback={"All voices."} /></span>
              <span><SiteCopy page="members" id="members.membersArchiveExperience.english4" fallback={"One archive."} /></span>
            </p>
            <small>
              <span className="members-archive__statement-prefix"><SiteCopy page="members" id="members.membersArchiveExperience.english5" fallback={"ALL MEMBERS ·"} />{' '}
              </span><SiteCopy page="members" id="members.membersArchiveExperience.english6" fallback={"ACTIVE & FORMER · BY PART"} /></small>
          </div>
        </div>
      </div>

      <div className="members-archive__directory">
        <div className="members-archive__directory-inner">
          <div className="members-archive__directory-header">
            <div className="members-archive__directory-copy members-archive__sr-only">
              <ArchiveHeading className="members-archive__directory-title"><SiteCopy page="members" id="members.membersArchiveExperience.text6" fallback={"단원 아카이브"} /></ArchiveHeading>
            </div>

            <div className="members-archive__filters">
              <div
                aria-label={editorCopy("members", "members.membersArchiveExperience.ariaLabel9", "활동 상태 필터")}
                className="members-archive__status-filters"
                role="group"
              >
                {statusFilters.map((filter) => (
                  <button
                    aria-pressed={statusFilter === filter.value}
                    className="members-archive__filter-button members-archive__filter-button--status"
                    key={filter.value}
                    onClick={() => setStatusFilter(filter.value)}
                    type="button"
                  >
                    {editorCopy('members', `members.directoryStatus.${filter.value}`, filter.label)}
                  </button>
                ))}
              </div>

              {statusFilter === 'active' && <div
                aria-label={editorCopy("members", "members.membersArchiveExperience.ariaLabel10", "파트 필터")}
                className="members-archive__part-filters"
                role="group"
              >
                {partFilters.map((filter) => (
                  <button
                    aria-pressed={partFilter === filter.value}
                    className="members-archive__filter-button members-archive__filter-button--part"
                    key={filter.value}
                    onClick={() => setPartFilter(filter.value)}
                    type="button"
                  >
                    {editorCopy('members', `members.part.${filter.value}`, filter.label)}
                  </button>
                ))}
              </div>}

              {members.length > 0 && <div className="members-archive__search">
                <div className="members-archive__search-field">
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                    <circle cx="10" cy="10" r="7" />
                    <path d="m15 15 6 6" />
                  </svg>
                  <input
                    aria-label={searchLabel}
                    autoCapitalize="none"
                    autoComplete="off"
                    autoCorrect="off"
                    enterKeyHint="search"
                    onChange={event => setSearch(event.currentTarget.value)}
                    onKeyDown={event => {
                      if (event.key !== 'Escape' || !search || event.nativeEvent.isComposing) return
                      event.preventDefault()
                      clearSearch()
                    }}
                    placeholder={searchLabel}
                    ref={searchInput}
                    spellCheck={false}
                    type="search"
                    value={search}
                  />
                  {search && <button
                    aria-label={editorCopy('members', 'members.search.clear', '검색어 지우기')}
                    className="members-archive__search-clear"
                    onClick={clearSearch}
                    type="button"
                  >
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                      <path d="M6 6l12 12M18 6 6 18" />
                    </svg>
                  </button>}
                </div>
                <p aria-live="polite" aria-atomic="true" className={query ? 'members-archive__search-count' : 'members-archive__sr-only'}>
                  {query
                    ? editorCopy('members', 'members.search.count', '검색 결과 {count}명').replace('{count}', String(filteredMembers.length))
                    : <><SiteCopy page="members" id="members.membersArchiveExperience.text11" fallback={"조건에 맞는 공개 단원 "} />{filteredMembers.length}{editorCopy("members", "members.fixed.MembersArchiveExperience.9f96b8e22c", "명")}</>}
                </p>
              </div>}
            </div>
          </div>

          {filteredMembers.length > 0 ? statusFilter === 'alumni' ? (
            <>
              {archive.members.length > 0 && <MemberNameList alumni members={archive.members} />}
              {archive.staff.length > 0 && <section className="members-archive__separate-roster" aria-labelledby="archive-staff-title">
                <h3 className="members-archive__group-title" id="archive-staff-title">{editorCopy('members', 'members.archive.staff', '스태프')}</h3>
                <StaffRoleGroups alumni groups={staffGroups} />
              </section>}
              {archive.accompanists.length > 0 && <section className="members-archive__separate-roster" aria-labelledby="archive-accompanists-title">
                <h3 className="members-archive__group-title" id="archive-accompanists-title">{editorCopy('members', 'members.archive.accompanists', '반주자')}</h3>
                <MemberNameList alumni members={archive.accompanists} />
              </section>}
            </>
          ) : (
            <div className="members-archive__groups">
              {visibleGroups.map((group) => (
                <section
                  aria-labelledby={`member-group-${group.key}`}
                  className="members-archive__group"
                  key={group.key}
                >
                  <h3
                    className="members-archive__group-title"
                    id={`member-group-${group.key}`}
                  >
                    {editorCopy('members', `members.groupHeading.${group.key}`, group.label)}
                  </h3>
                  <MemberNameList members={group.members} />
                </section>
              ))}
            </div>
          ) : (
            <div className="members-archive__empty" role={query ? undefined : 'status'}>
              <strong><SiteCopy page="members" id="members.membersArchiveExperience.text12" fallback={"조건에 맞는 공개 단원이 없습니다."} /></strong>
              <p>{query && selectedMembers.length > 0
                ? <SiteCopy page="members" id="members.search.emptyHint" fallback="이름의 일부를 입력하거나 검색어를 지워 보세요." />
                : statusFilter === 'alumni'
                ? <SiteCopy page="members" id="members.alumni.emptyHint" fallback="공개된 단원이 등록되면 이곳에 표시됩니다." />
                : <SiteCopy page="members" id="members.membersArchiveExperience.text13" fallback="활동 상태나 파트 필터를 바꾸어 다시 살펴보세요." />}</p>
            </div>
          )}

          {statusFilter === 'active' && (partFilter === 'all' || partFilter === 'staff') && staffGroups.length > 0 && <section className="members-archive__separate-roster" aria-labelledby="member-group-staff">
            <h3 className="members-archive__group-title" id="member-group-staff">{editorCopy('members', 'members.groupHeading.staff', 'STAFF')}</h3>
            <StaffRoleGroups groups={staffGroups} />
          </section>}

          <div className="members-archive__directory-footer">
            <p><SiteCopy page="members" id="members.membersArchiveExperience.text7" fallback={"현재 활동 중인 단원과 이전 활동 단원을 한 명단 안에서 살펴봅니다."} /></p>
            <p className="members-archive__privacy-note"><SiteCopy page="members" id="members.membersArchiveExperience.text5" fallback={"이름은 공개 설정에 따라 전체·부분·비공개 방식으로 표시됩니다."} /></p>
            <p><SiteCopy page="members" id="members.membersArchiveExperience.text14" fallback={"모든 활동 시기와 파트가 한 아카이브 안에서 이어집니다."} /></p>
          </div>
        </div>
      </div>
    </section>
  )
}

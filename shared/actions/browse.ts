import { register, route } from '../../modules/operations/index'
import { browsePrompt, type BrowsePrompt } from '../browsePrompt'

export function browse<Task extends BrowsePrompt['task']>(task: Task) {
  return register('browse', text => {
    const query = browsePrompt(text)
    return query?.task === task ? query as Extract<BrowsePrompt, { task: Task }> : undefined
  }, () => route(task, 'read'))
}

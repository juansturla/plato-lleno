import type { Route } from '../../lib/route'

export default function Celebration({ route }: { route: Route }) { return <span hidden>{route.page}</span> }

import { EntityManager } from 'typeorm';

export interface MeetingRoundRobinQueueItem {
  managerUserId: number;
  priority: number;
}

export interface MeetingRoundRobinMetadata {
  assignmentDate: string;
  roundRobinLimit: number;
  effectivePoolSize: number;
  rotationPosition: number;
  dailyAssignmentNumber: string;
  poolManagerUserIds: number[];
  overflowManagerUserIds: number[];
  poolChanged: boolean;
  initialManagerUserId: number;
  initialPriority: number;
}

export async function consumeMeetingRoundRobinPosition(
  tx: EntityManager,
  cityKey: string,
  eligibleQueue: MeetingRoundRobinQueueItem[],
): Promise<{
  queue: MeetingRoundRobinQueueItem[];
  metadata: MeetingRoundRobinMetadata;
}> {
  if (!tx.queryRunner?.isTransactionActive) {
    throw new Error(
      'Round-robin assignment requires an active transaction',
    );
  }

  if (!cityKey || eligibleQueue.length === 0) {
    throw new Error(
      'Round-robin assignment requires a city and eligible managers',
    );
  }

  const managerIds = eligibleQueue.map(
    (item) => item.managerUserId,
  );

  if (new Set(managerIds).size !== managerIds.length) {
    throw new Error(
      'Duplicate managers in round-robin assignment queue',
    );
  }

  // Automatically initialize configuration for newly added cities.
  await tx.query(
    `
      INSERT INTO public.meeting_city_round_robin_config (
        city_key,
        round_robin_limit,
        updated_by_name
      )
      VALUES ($1, 3, 'SYSTEM')
      ON CONFLICT (city_key) DO NOTHING
    `,
    [cityKey],
  );

  const configRows = await tx.query(
    `
      SELECT round_robin_limit
      FROM public.meeting_city_round_robin_config
      WHERE city_key = $1
      FOR SHARE
    `,
    [cityKey],
  );

  const roundRobinLimit = Number(
    configRows[0]?.round_robin_limit,
  );

  if (
    !Number.isSafeInteger(roundRobinLimit) ||
    roundRobinLimit < 1
  ) {
    throw new Error('Invalid city round-robin limit');
  }

  const orderedQueue = [...eligibleQueue].sort(
    (a, b) => a.priority - b.priority,
  );

  const pool = orderedQueue.slice(0, roundRobinLimit);
  const overflow = orderedQueue.slice(roundRobinLimit);

  const poolSignature = JSON.stringify(
    pool.map((item) => ({
      managerUserId: item.managerUserId,
      priority: item.priority,
    })),
  );

  // Serialize rotation for this city before determining
  // the Indian calendar date. A request waiting across
  // midnight must use the date after obtaining this lock.
  await tx.query(
    `
      SELECT pg_advisory_xact_lock(
        hashtextextended(
          'meeting-round-robin:' || $1::text,
          0
        )
      )
    `,
    [cityKey],
  );

  // Use database time after acquiring the city lock.
  const dateRows = await tx.query(
    `
      SELECT to_char(
        clock_timestamp() AT TIME ZONE 'Asia/Kolkata',
        'YYYY-MM-DD'
      ) AS assignment_date
    `,
  );

  const assignmentDate = String(
    dateRows[0]?.assignment_date || '',
  );

  if (!/^\d{4}-\d{2}-\d{2}$/.test(assignmentDate)) {
    throw new Error('Invalid round-robin assignment date');
  }

  // A new date automatically starts at position zero.
  await tx.query(
    `
      INSERT INTO public.meeting_city_round_robin_state (
        city_key,
        assignment_date,
        pool_signature,
        next_position,
        total_assignments
      )
      VALUES ($1, $2::date, $3, 0, 0)
      ON CONFLICT (city_key, assignment_date)
      DO NOTHING
    `,
    [cityKey, assignmentDate, poolSignature],
  );

  // Serialize assignments for the same city and date.
  const stateRows = await tx.query(
    `
      SELECT
        pool_signature,
        next_position,
        total_assignments
      FROM public.meeting_city_round_robin_state
      WHERE city_key = $1
        AND assignment_date = $2::date
      FOR UPDATE
    `,
    [cityKey, assignmentDate],
  );

  const state = stateRows[0];

  if (!state) {
    throw new Error('Round-robin state could not be locked');
  }

  const poolChanged =
    state.pool_signature !== poolSignature;

  const savedPosition = Number(state.next_position);

  if (
    !Number.isSafeInteger(savedPosition) ||
    savedPosition < 0
  ) {
    throw new Error('Invalid saved round-robin position');
  }

  // Restart rotation if the effective pool has changed.
  const position = poolChanged
    ? 0
    : savedPosition % pool.length;

  const rotatedPool = [
    ...pool.slice(position),
    ...pool.slice(0, position),
  ];

  // Exhaust the rotation pool before overflow managers.
  const queue = [...rotatedPool, ...overflow];

  const selected = queue[0];

  const nextPosition = (position + 1) % pool.length;

  const updatedRows = await tx.query(
    `
      UPDATE public.meeting_city_round_robin_state
      SET
        pool_signature = $3,
        next_position = $4,
        total_assignments = total_assignments + 1,
        last_manager_user_id = $5,
        last_assigned_at = clock_timestamp(),
        updated_at = clock_timestamp()
      WHERE city_key = $1
        AND assignment_date = $2::date
      RETURNING total_assignments
    `,
    [
      cityKey,
      assignmentDate,
      poolSignature,
      nextPosition,
      selected.managerUserId,
    ],
  );

  // TypeORM PostgreSQL UPDATE queries can return
  // [returnedRows, affectedRowCount] instead of flat rows.
  const returnedRows = Array.isArray(updatedRows[0])
    ? updatedRows[0]
    : updatedRows;

  const totalAssignments =
    returnedRows[0]?.total_assignments;

  if (
    totalAssignments === undefined ||
    totalAssignments === null ||
    !/^[1-9][0-9]*$/.test(String(totalAssignments))
  ) {
    throw new Error(
      'Invalid round-robin assignment counter returned by database',
    );
  }

  return {
    queue,
    metadata: {
      assignmentDate,
      roundRobinLimit,
      effectivePoolSize: pool.length,
      rotationPosition: position + 1,
      dailyAssignmentNumber: String(
        totalAssignments,
      ),
      poolManagerUserIds: pool.map(
        (item) => item.managerUserId,
      ),
      overflowManagerUserIds: overflow.map(
        (item) => item.managerUserId,
      ),
      poolChanged,
      initialManagerUserId: selected.managerUserId,
      initialPriority: selected.priority,
    },
  };
}

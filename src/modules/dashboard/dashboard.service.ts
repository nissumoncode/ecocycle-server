import CollectionRequest from "../requests/request.model.js";
import Payment from "../payments/payment.model.js";
import Recycling from "../recycling/recycling.model.js";
import {
  REQUEST_STATUS,
  PAYMENT_STATUS,
  PROCESSING_STATUS,
  USER_ROLES,
} from "../../constants/index.js";
import { getUserCollection } from "../../utils/userLookup.js";

export const getCustomerDashboard = async (customerId: string) => {
  const requests = await CollectionRequest.find({ customerId })
    .sort({ createdAt: -1 })
    .limit(5)
    .lean();

  const [
    totalRequests,
    pendingRequests,
    scheduledPickups,
    completedCollections,
    wasteResult,
    paymentResult,
    statusOverview,
  ] = await Promise.all([
    CollectionRequest.countDocuments({ customerId }),
    CollectionRequest.countDocuments({
      customerId,
      status: {
        $in: [REQUEST_STATUS.REQUESTED, REQUEST_STATUS.APPROVED],
      },
    }),
    CollectionRequest.countDocuments({
      customerId,
      status: REQUEST_STATUS.SCHEDULED,
    }),
    CollectionRequest.countDocuments({
      customerId,
      status: REQUEST_STATUS.COMPLETED,
    }),
    CollectionRequest.aggregate([
      { $match: { customerId } },
      {
        $group: {
          _id: null,
          total: {
            $sum: {
              $cond: [
                {
                  $in: [
                    "$status",
                    [
                      REQUEST_STATUS.COLLECTED,
                      REQUEST_STATUS.AWAITING_PAYMENT,
                      REQUEST_STATUS.PAID,
                      REQUEST_STATUS.COMPLETED,
                    ],
                  ],
                },
                { $ifNull: ["$actualWeight", 0] },
                0,
              ],
            },
          },
        },
      },
    ]),
    Payment.aggregate([
      {
        $match: {
          customerId,
          status: PAYMENT_STATUS.PAID,
        },
      },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
    CollectionRequest.aggregate([
      { $match: { customerId } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
  ]);

  return {
    stats: {
      totalRequests,
      pendingRequests,
      scheduledPickups,
      completedCollections,
      totalWasteCollected: Number((wasteResult[0]?.total ?? 0).toFixed(2)),
      totalAmountPaid: Number((paymentResult[0]?.total ?? 0).toFixed(2)),
    },
    statusOverview: statusOverview.map((item) => ({
      status: item._id,
      count: item.count,
    })),
    recentRequests: requests,
  };
};

export const getOperatorDashboard = async (operatorId: string) => {
  const collectedRequestStatuses = [
    REQUEST_STATUS.COLLECTED,
    REQUEST_STATUS.AWAITING_PAYMENT,
    REQUEST_STATUS.PAID,
    REQUEST_STATUS.COMPLETED,
  ];

  // Start of the last seven calendar days in Bangladesh time.
  const dhakaNow = new Date(Date.now() + 6 * 60 * 60 * 1000);
  dhakaNow.setUTCHours(0, 0, 0, 0);
  dhakaNow.setUTCDate(dhakaNow.getUTCDate() - 6);

  const sevenDayStart = new Date(
    dhakaNow.getTime() - 6 * 60 * 60 * 1000
  );
  const sevenDayEnd = new Date(
    sevenDayStart.getTime() + 7 * 24 * 60 * 60 * 1000
  );

  const [
    totalAssigned,
    newAssigned,
    scheduledPickups,
    collectedRequests,
    completedRequests,
    totalWeightResult,
    categoryDistribution,
    monthlyCollections,
    dailyCollections,
    statusDistribution,
    recentRequests,
  ] = await Promise.all([
    CollectionRequest.countDocuments({ assignedOperatorId: operatorId }),

    CollectionRequest.countDocuments({
      assignedOperatorId: operatorId,
      status: REQUEST_STATUS.APPROVED,
    }),

    CollectionRequest.countDocuments({
      assignedOperatorId: operatorId,
      status: REQUEST_STATUS.SCHEDULED,
    }),

    CollectionRequest.countDocuments({
      assignedOperatorId: operatorId,
      status: {
        $in: [
          REQUEST_STATUS.COLLECTED,
          REQUEST_STATUS.AWAITING_PAYMENT,
          REQUEST_STATUS.PAID,
        ],
      },
    }),

    CollectionRequest.countDocuments({
      assignedOperatorId: operatorId,
      status: REQUEST_STATUS.COMPLETED,
    }),

    CollectionRequest.aggregate([
      {
        $match: {
          assignedOperatorId: operatorId,
          status: { $in: collectedRequestStatuses },
        },
      },
      {
        $group: {
          _id: null,
          totalWeight: { $sum: { $ifNull: ["$actualWeight", 0] } },
        },
      },
    ]),

    CollectionRequest.aggregate([
      {
        $match: {
          assignedOperatorId: operatorId,
          status: { $in: collectedRequestStatuses },
        },
      },
      { $unwind: "$categories" },
      { $match: { "categories.actualWeight": { $gt: 0 } } },
      {
        $group: {
          _id: "$categories.categoryName",
          weight: { $sum: "$categories.actualWeight" },
          count: { $sum: 1 },
        },
      },
      { $sort: { weight: -1 } },
    ]),

    CollectionRequest.aggregate([
      {
        $match: {
          assignedOperatorId: operatorId,
          status: { $in: collectedRequestStatuses },
          collectionDate: { $ne: null },
        },
      },
      {
        $group: {
          _id: {
            year: {
              $year: {
                date: "$collectionDate",
                timezone: "Asia/Dhaka",
              },
            },
            month: {
              $month: {
                date: "$collectionDate",
                timezone: "Asia/Dhaka",
              },
            },
          },
          requests: { $sum: 1 },
          collectedWeight: { $sum: { $ifNull: ["$actualWeight", 0] } },
        },
      },
      { $sort: { "_id.year": -1, "_id.month": -1 } },
      { $limit: 12 },
      { $sort: { "_id.year": 1, "_id.month": 1 } },
    ]),

    CollectionRequest.aggregate([
      {
        $match: {
          assignedOperatorId: operatorId,
          status: { $in: collectedRequestStatuses },
          collectionDate: { $gte: sevenDayStart, $lt: sevenDayEnd },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: "%Y-%m-%d",
              date: "$collectionDate",
              timezone: "Asia/Dhaka",
            },
          },
          weight: { $sum: { $ifNull: ["$actualWeight", 0] } },
        },
      },
      { $sort: { _id: 1 } },
    ]),

    CollectionRequest.aggregate([
      { $match: { assignedOperatorId: operatorId } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),

    CollectionRequest.find({ assignedOperatorId: operatorId })
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
  ]);

  return {
    stats: {
      totalAssigned,
      newAssigned,
      scheduledPickups,
      collectedRequests,
      completedRequests,
      totalCollectedWeight: Number(
        (totalWeightResult[0]?.totalWeight ?? 0).toFixed(2)
      ),
    },

    categoryDistribution: categoryDistribution.map((entry) => ({
      category: entry._id,
      weight: Number((entry.weight ?? 0).toFixed(2)),
      count: entry.count,
    })),

    monthlyCollections: monthlyCollections.map((entry) => ({
      month: `${entry._id.year}-${String(entry._id.month).padStart(2, "0")}`,
      requests: entry.requests,
      collectedWeight: Number((entry.collectedWeight ?? 0).toFixed(2)),
    })),

    dailyCollections: dailyCollections.map((entry) => ({
      date: entry._id,
      weight: Number((entry.weight ?? 0).toFixed(2)),
    })),

    statusDistribution: statusDistribution.map((entry) => ({
      status: entry._id,
      count: entry.count,
    })),

    recentRequests,
  };
};
export const getAdminDashboard = async () => {
  const userCollection = getUserCollection();

  const collectedRequestStatuses = [
    REQUEST_STATUS.AWAITING_PAYMENT,
    REQUEST_STATUS.PAID,
    REQUEST_STATUS.COMPLETED,
  ];

  const [
    totalCustomers,
    totalOperators,
    totalRequests,
    pendingRequests,
    scheduledPickups,
    completedRequests,
    totalWasteAgg,
    recyclingTotalsAgg,
    totalRevenueAgg,
    monthlyCollectionsAgg,
    monthlyRevenueAgg,
    categoryDistributionAgg,
    statusDistributionAgg,
    areaStatsAgg,
    centerPerformanceAgg,
    recentRequests,
  ] = await Promise.all([
    userCollection.countDocuments({ role: USER_ROLES.CUSTOMER }),
    userCollection.countDocuments({ role: USER_ROLES.OPERATOR }),
    CollectionRequest.countDocuments(),
    CollectionRequest.countDocuments({
      status: { $in: [REQUEST_STATUS.REQUESTED, REQUEST_STATUS.APPROVED] },
    }),
    CollectionRequest.countDocuments({ status: REQUEST_STATUS.SCHEDULED }),
    CollectionRequest.countDocuments({ status: REQUEST_STATUS.COMPLETED }),
    CollectionRequest.aggregate([
      {
        $match: {
          status: { $in: collectedRequestStatuses },
        },
      },
      {
        $group: {
          _id: null,
          totalWaste: { $sum: { $ifNull: ["$actualWeight", 0] } },
        },
      },
    ]),
    Recycling.aggregate([
      {
        $match: {
          status: PROCESSING_STATUS.PROCESSED,
        },
      },
      {
        $group: {
          _id: null,
          recyclable: { $sum: "$recyclableWeight" },
          nonRecyclable: { $sum: "$nonRecyclableWeight" },
        },
      },
    ]),
    Payment.aggregate([
      { $match: { status: PAYMENT_STATUS.PAID } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
    CollectionRequest.aggregate([
      {
        $match: {
          status: { $in: collectedRequestStatuses },
          collectionDate: { $type: "date" },
        },
      },
      {
        $group: {
          _id: {
            year: { $year: "$collectionDate" },
            month: { $month: "$collectionDate" },
          },
          requests: { $sum: 1 },
          collectedWeight: { $sum: { $ifNull: ["$actualWeight", 0] } },
        },
      },
      { $sort: { "_id.year": -1, "_id.month": -1 } },
      { $limit: 12 },
      { $sort: { "_id.year": 1, "_id.month": 1 } },
    ]),
    Payment.aggregate([
      { $match: { status: PAYMENT_STATUS.PAID } },
      {
        $group: {
          _id: {
            year: { $year: { $ifNull: ["$paidAt", "$createdAt"] } },
            month: { $month: { $ifNull: ["$paidAt", "$createdAt"] } },
          },
          revenue: { $sum: "$amount" },
          count: { $sum: 1 },
        },
      },
      { $sort: { "_id.year": -1, "_id.month": -1 } },
      { $limit: 12 },
      { $sort: { "_id.year": 1, "_id.month": 1 } },
    ]),
    CollectionRequest.aggregate([
      {
        $match: {
          status: { $in: collectedRequestStatuses },
        },
      },
      { $unwind: "$categories" },
      {
        $group: {
          _id: "$categories.categoryName",
          collectedWeight: { $sum: { $ifNull: ["$categories.actualWeight", 0] } },
          estimatedWeight: { $sum: "$categories.estimatedWeight" },
          requests: { $sum: 1 },
        },
      },
      { $sort: { collectedWeight: -1, estimatedWeight: -1 } },
    ]),
    CollectionRequest.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    CollectionRequest.aggregate([
      {
        $group: {
          _id: { city: "$city", areaName: "$areaName" },
          requests: { $sum: 1 },
          collectedWeight: {
            $sum: {
              $cond: [
                { $in: ["$status", collectedRequestStatuses] },
                { $ifNull: ["$actualWeight", 0] },
                0,
              ],
            },
          },
        },
      },
      { $sort: { requests: -1 } },
      { $limit: 15 },
    ]),
    Recycling.aggregate([
      {
        $match: {
          status: PROCESSING_STATUS.PROCESSED,
          recyclingCenterId: { $exists: true, $ne: null },
        },
      },
      {
        $group: {
          _id: {
            centerId: "$recyclingCenterId",
            centerName: "$recyclingCenterName",
          },
          records: { $sum: 1 },
          recyclableWeight: { $sum: "$recyclableWeight" },
          nonRecyclableWeight: { $sum: "$nonRecyclableWeight" },
        },
      },
      { $sort: { recyclableWeight: -1 } },
    ]),
    CollectionRequest.find().sort({ createdAt: -1 }).limit(6).lean(),
  ]);

  const totalRecycled = Number(
    (recyclingTotalsAgg[0]?.recyclable ?? 0).toFixed(2)
  );
  const totalNonRecycled = Number(
    (recyclingTotalsAgg[0]?.nonRecyclable ?? 0).toFixed(2)
  );

  return {
    stats: {
      totalCustomers,
      totalOperators,
      totalRequests,
      pendingRequests,
      scheduledPickups,
      completedRequests,
      totalWasteCollected: Number(
        (totalWasteAgg[0]?.totalWaste ?? 0).toFixed(2)
      ),
      totalRecycledWaste: totalRecycled,
      totalNonRecycledWaste: totalNonRecycled,
      totalRevenue: Number((totalRevenueAgg[0]?.total ?? 0).toFixed(2)),
    },
    monthlyCollections: monthlyCollectionsAgg.map((entry) => ({
      month: `${entry._id.year}-${String(entry._id.month).padStart(2, "0")}`,
      requests: entry.requests,
      collectedWeight: Number((entry.collectedWeight ?? 0).toFixed(2)),
    })),
    monthlyRevenue: monthlyRevenueAgg.map((entry) => ({
      month: `${entry._id.year}-${String(entry._id.month).padStart(2, "0")}`,
      revenue: Number((entry.revenue ?? 0).toFixed(2)),
      transactions: entry.count,
    })),
    categoryDistribution: categoryDistributionAgg.map((entry) => ({
      category: entry._id,
      collectedWeight: Number((entry.collectedWeight ?? 0).toFixed(2)),
      estimatedWeight: Number((entry.estimatedWeight ?? 0).toFixed(2)),
      requests: entry.requests,
    })),
    recycledVsNonRecycled: [
      { name: "Recycled", weight: totalRecycled },
      { name: "Non-Recycled", weight: totalNonRecycled },
    ],
    statusDistribution: statusDistributionAgg.map((entry) => ({
      status: entry._id,
      count: entry.count,
    })),
    areaStats: areaStatsAgg.map((entry) => ({
      city: entry._id.city,
      areaName: entry._id.areaName,
      requests: entry.requests,
      collectedWeight: Number((entry.collectedWeight ?? 0).toFixed(2)),
    })),
    recyclingCenterPerformance: centerPerformanceAgg.map((entry) => ({
      centerId: entry._id.centerId,
      centerName: entry._id.centerName || "Unknown Center",
      records: entry.records,
      recyclableWeight: Number((entry.recyclableWeight ?? 0).toFixed(2)),
      nonRecyclableWeight: Number((entry.nonRecyclableWeight ?? 0).toFixed(2)),
    })),
    recentRequests,
  };
};

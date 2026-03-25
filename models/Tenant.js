const mongoose = require("mongoose");

const tenantSchema = new mongoose.Schema(
  {
    tenantName: {
      type: String,
      required: true,
      trim: true,
    },

    hostUrl: {
      type: String,
      required: true,
      trim: true,
    },

    integrationPackagesUrl: {
      type: String,
      required: true,
    },

    isAuthenticated: {
      type: Boolean,
      default: false, // initially false
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Tenant", tenantSchema);